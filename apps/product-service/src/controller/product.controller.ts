import { isArray } from 'util';
import { ValidationError } from '../../../../packages/error-handler';
import prisma from '../../../../packages/libs/prisma';

import { NextFunction, Request, Response } from 'express';
import imageKit from '../../../../packages/libs/imageKit';
import { Prisma } from '../../../../generated/prisma';
import {
  getCache,
  setCache,
  delCache,
  delCacheByPattern,
} from '../../../../packages/redis/redis';

const DEFAULT_SITE_CATEGORIES = [
  'Electronics',
  'Fashion',
  'Home & Kitchen',
  'Sports & Fitness',
];

const DEFAULT_SITE_SUBCATEGORIES: Record<string, string[]> = {
  Electronics: ['Mobiles', 'Laptops', 'Accessories', 'Gaming'],
  Fashion: ['Men', 'Women', 'Footwear', 'Bags & Accessories'],
  'Home & Kitchen': ['Furniture', 'Appliances', 'Decor'],
  'Sports & Fitness': ['Gym Equipment', 'Outdoor Sports', 'Wearables'],
};

const CATEGORIES_CACHE_KEY = 'cache:categories';

const parseSubCategoryList = (input: unknown): string[] => {
  const rawItems = Array.isArray(input)
    ? input.map((item) => String(item))
    : typeof input === 'string'
      ? input.split(',')
      : [];

  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const item of rawItems) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(trimmed);
    }
  }

  return cleaned;
};

const ensureSiteConfig = async () => {
  const existing = await prisma.site_config.findFirst();
  if (existing) return existing;

  return prisma.site_config.create({
    data: {
      categories: DEFAULT_SITE_CATEGORIES,
      subCategories: DEFAULT_SITE_SUBCATEGORIES,
    },
  });
};

const normalizeSubCategoriesMap = (
  raw: Prisma.JsonValue | null | undefined,
): Record<string, string[]> => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    result[key] = parseSubCategoryList(value);
  }
  return result;
};

export const getCategories = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const cached = await getCache(CATEGORIES_CACHE_KEY);
    if (cached) {
      return res.status(200).json(cached);
    }

    const config = await ensureSiteConfig();

    const payload = {
      categories: config.categories,
      subCategories: config.subCategories,
    };
    await setCache(CATEGORIES_CACHE_KEY, payload, 3600);

    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const createCategory = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const rawName = req.body?.category ?? req.body?.name;
    const categoryName = typeof rawName === 'string' ? rawName.trim() : '';

    if (categoryName.length < 2 || categoryName.length > 60) {
      return next(
        new ValidationError(
          'Category name must be between 2 and 60 characters.',
        ),
      );
    }

    const initialSubs = parseSubCategoryList(
      req.body?.subCategories ?? req.body?.subCategory,
    );

    const invalidSub = initialSubs.find((s) => s.length < 2 || s.length > 60);
    if (invalidSub) {
      return next(
        new ValidationError(
          'Each subcategory must be between 2 and 60 characters.',
        ),
      );
    }

    const config = await ensureSiteConfig();
    const duplicate = config.categories.find(
      (c) => c.trim().toLowerCase() === categoryName.toLowerCase(),
    );

    if (duplicate) {
      return next(
        new ValidationError(`Category "${duplicate}" already exists.`),
      );
    }

    const subCategoriesMap = normalizeSubCategoriesMap(config.subCategories);
    subCategoriesMap[categoryName] = initialSubs;

    const updated = await prisma.site_config.update({
      where: { id: config.id },
      data: {
        categories: [...config.categories, categoryName],
        subCategories: subCategoriesMap,
      },
    });

    await delCache(CATEGORIES_CACHE_KEY);

    return res.status(201).json({
      success: true,
      message: `Category "${categoryName}" created successfully`,
      category: categoryName,
      categories: updated.categories,
      subCategories: updated.subCategories,
    });
  } catch (error) {
    return next(error);
  }
};

export const addSubCategory = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const rawCategory = req.body?.category;
    const categoryInput =
      typeof rawCategory === 'string' ? rawCategory.trim() : '';

    if (!categoryInput) {
      return next(new ValidationError('Category is required.'));
    }

    const incomingSubs = parseSubCategoryList(
      req.body?.subCategories ?? req.body?.subCategory,
    );

    if (incomingSubs.length === 0) {
      return next(new ValidationError('Subcategory name is required.'));
    }

    const invalidSub = incomingSubs.find((s) => s.length < 2 || s.length > 60);
    if (invalidSub) {
      return next(
        new ValidationError(
          'Each subcategory must be between 2 and 60 characters.',
        ),
      );
    }

    const config = await ensureSiteConfig();
    const canonicalCategory = config.categories.find(
      (c) => c.trim().toLowerCase() === categoryInput.toLowerCase(),
    );

    if (!canonicalCategory) {
      return next(new ValidationError('Selected category does not exist.'));
    }

    const subCategoriesMap = normalizeSubCategoriesMap(config.subCategories);
    const existingSubs = subCategoriesMap[canonicalCategory] || [];
    const existingKeys = new Set(existingSubs.map((s) => s.toLowerCase()));

    const added: string[] = [];
    for (const sub of incomingSubs) {
      if (!existingKeys.has(sub.toLowerCase())) {
        existingKeys.add(sub.toLowerCase());
        added.push(sub);
      }
    }

    if (added.length === 0) {
      return next(
        new ValidationError(
          'Subcategory already exists under this category.',
        ),
      );
    }

    subCategoriesMap[canonicalCategory] = [...existingSubs, ...added];

    const updated = await prisma.site_config.update({
      where: { id: config.id },
      data: {
        subCategories: subCategoriesMap,
      },
    });

    await delCache(CATEGORIES_CACHE_KEY);

    return res.status(200).json({
      success: true,
      message: `Added ${added.length > 1 ? 'subcategories' : `"${added[0]}"`} to ${canonicalCategory}`,
      category: canonicalCategory,
      added,
      categories: updated.categories,
      subCategories: updated.subCategories,
    });
  } catch (error) {
    return next(error);
  }
};

export const createDiscountCodes = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { public_name, discountType, discountValue, discountCode } = req.body;

    if (!public_name || !discountType || !discountValue || !discountCode) {
      return next(new ValidationError('All fields are required'));
    }

    const isDiscountCode = await prisma.discount_codes.findUnique({
      where: { discountCode },
    });

    if (isDiscountCode) {
      return next(
        new ValidationError(
          'Discount code already available please use a different code.',
        ),
      );
    }

    const discount_code = await prisma.discount_codes.create({
      data: {
        public_name,
        discountCode,
        discountType,
        discountValue: parseFloat(discountValue),
        sellerId: req.seller?.id || '',
      },
    });

    return res.status(200).json({
      success: true,
      discount_code,
    });
  } catch (error) {
    next(error);
  }
};

export const getDiscountCodes = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const discount_codes = await prisma.discount_codes.findMany({
      where: {
        sellerId: req.seller?.id || '',
      },
    });

    res.status(200).json({
      success: true,
      discount_codes,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteDiscountCode = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    const sellerId = req.seller?.id || '';

    if (!id || isArray(id)) {
      return next(new ValidationError('Discount code ID is required'));
    }

    const findDiscountCode = await prisma.discount_codes.findFirst({
      where: {
        id: id,
      },
      select: {
        id: true,
        sellerId: true,
      },
    });

    if (!findDiscountCode) {
      return next(new ValidationError('Discount code not found'));
    }

    if (findDiscountCode.sellerId !== sellerId) {
      return next(
        new ValidationError(
          'You are not authorized to delete this discount code',
        ),
      );
    }

    await prisma.discount_codes['delete']({
      where: {
        id: id,
      },
    });

    res.status(200).json({
      success: true,
      message: 'Discount code deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const uploadProductImage = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { fileName } = req.body;

    const response = await imageKit.upload({
      file: fileName,
      fileName: `Product-${Date.now()}.jpg`,
      folder: '/products',
    });

    res.status(200).json({
      success: true,
      fileId: response.fileId,
      file_url: response.url,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteProductImage = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { fileId } = req.body;
    if (!fileId) {
      return next(new ValidationError('File ID is required'));
    }

    const response = await imageKit.deleteFile(fileId);

    res.status(200).json({
      success: true,
      message: 'Image deleted successfully',
      response,
    });
  } catch (error) {
    next(error);
  }
};

export const createProduct = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const {
      title,
      description,
      detailedDescription,
      tags,
      warranty,
      slug,
      brand,
      cashOnDelivery = 'yes',
      video_url,
      videoUrl,
      category,
      colors = [],
      sizes = [],
      discountCodes,
      discountCode,
      stock,
      sale_price,
      salePrice,
      regular_price,
      regularPrice,
      subCategory,
      customProperties = {},
      images = [],
      specifications = [],
      status = 'Active',
    } = req.body;

    const actualSalePrice = sale_price ?? salePrice;
    const actualRegularPrice = regular_price ?? regularPrice;
    const actualVideoUrl = video_url ?? videoUrl;
    const actualDiscountCode = discountCodes ?? discountCode;

    if (status !== 'Draft') {
      if (
        !title ||
        !description ||
        !detailedDescription ||
        !tags ||
        !warranty ||
        !slug ||
        !category ||
        !subCategory ||
        actualSalePrice === undefined ||
        actualSalePrice === null ||
        actualSalePrice === '' ||
        stock === undefined ||
        stock === null ||
        stock === ''
      ) {
        return next(
          new ValidationError('All required fields must be provided'),
        );
      }
    } else {
      if (!title || !slug) {
        return next(
          new ValidationError('Title and slug are required to save draft'),
        );
      }
    }

    const isSlugExist = await prisma.products.findUnique({
      where: { slug },
    });

    if (isSlugExist) {
      return next(
        new ValidationError(
          'Product slug already exists. Please choose another slug!',
        ),
      );
    }

    const parsedSalePrice = actualSalePrice ? parseFloat(actualSalePrice) : 0;
    const parsedRegularPrice = actualRegularPrice
      ? parseFloat(actualRegularPrice)
      : null;
    const parsedStock = stock ? parseInt(stock, 10) : 0;

    const formattedDiscountCodes = Array.isArray(actualDiscountCode)
      ? (actualDiscountCode as string[])
      : actualDiscountCode
        ? [actualDiscountCode as string]
        : [];

    const formattedTags = Array.isArray(tags)
      ? (tags as string[])
      : typeof tags === 'string' && tags.trim() !== ''
        ? tags
            .split(',')
            .map((t: string) => t.trim())
            .filter(Boolean)
        : [];

    const productImages = Array.isArray(images)
      ? images
          .filter((img: any) => img && (img.fileUrl || img.url))
          .map((img: any) => ({
            file_id: img.fileId || img.file_id || '',
            url: img.fileUrl || img.url || '',
          }))
      : [];

    const product = await prisma.products.create({
      data: {
        title,
        description: description || '',
        detailedDescription: detailedDescription || '',
        tags: formattedTags,
        warranty: warranty || '',
        slug,
        brand: brand || null,
        cashOnDelivery: cashOnDelivery || 'yes',
        video_url: actualVideoUrl || null,
        category: category || '',
        subCategory: subCategory || '',
        colors: Array.isArray(colors) ? (colors as string[]) : [],
        sizes: Array.isArray(sizes) ? (sizes as string[]) : [],
        discountCodes: formattedDiscountCodes,
        stock: parsedStock,
        sale_price: parsedSalePrice,
        regular_price: parsedRegularPrice,
        customProperties: customProperties as any,
        images: {
          create: productImages,
        },
        specifications: Array.isArray(specifications)
          ? (specifications as any)
          : [],
        sellerId: req.seller?.id || '',
        shopId: req.seller?.shop?.id || null,
        status: status === 'Draft' ? 'Draft' : 'Active',
      },
      include: {
        images: true,
      },
    });

    // Invalidate product catalog cache
    await delCacheByPattern('cache:products:*');

    return res.status(201).json({
      success: true,
      message:
        status === 'Draft'
          ? 'Product draft saved successfully'
          : 'Product created successfully',
      product,
    });
  } catch (error) {
    next(error);
  }
};

export const getProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { includeDeleted, deletedOnly } = req.query;

    let isDeletedFilter: any = false;
    if (deletedOnly === 'true') {
      isDeletedFilter = true;
    } else if (includeDeleted === 'true') {
      isDeletedFilter = undefined;
    }

    const whereClause: any = {
      sellerId: req.seller?.id || '',
    };

    if (isDeletedFilter !== undefined) {
      whereClause.isDeleted = isDeletedFilter;
    }

    const allProducts = await prisma.products.findMany({
      where: whereClause,
      include: {
        images: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    res.status(200).json({
      success: true,
      products: allProducts,
    });
  } catch (error) {
    next(error);
  }
};

export const getAllProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;
    const type = req.query.type as string;
    const category = req.query.category as string;
    const subCategory = req.query.subCategory as string;
    const search = req.query.search as string;

    const cacheKey = `cache:products:all:${page}:${limit}:${type || 'all'}:${category || 'all'}:${subCategory || 'all'}:${search || ''}`;
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.status(200).json(cached);
    }

    const baseFilter: Prisma.productsWhereInput = {
      isDeleted: false,
      status: 'Active',
    };

    if (category) {
      baseFilter.category = category;
    }

    if (subCategory) {
      baseFilter.subCategory = subCategory;
    }

    if (search) {
      baseFilter.OR = [
        {
          title: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          description: {
            contains: search,
            mode: 'insensitive',
          },
        },
      ];
    }

    let orderBy: Prisma.productsOrderByWithRelationInput = {
      totalSales: 'desc',
    };

    if (type === 'latest') {
      orderBy = { createdAt: 'desc' };
    } else if (type === 'topSales') {
      orderBy = { totalSales: 'desc' };
    } else if (type === 'priceLowToHigh') {
      orderBy = { sale_price: 'asc' };
    } else if (type === 'priceHighToLow') {
      orderBy = { sale_price: 'desc' };
    }

    const [products, total, top10Products] = await Promise.all([
      prisma.products.findMany({
        skip,
        take: limit,
        where: baseFilter,
        include: {
          images: true,
          shop: true,
        },
        orderBy,
      }),
      prisma.products.count({
        where: baseFilter,
      }),
      prisma.products.findMany({
        take: 10,
        where: {
          isDeleted: false,
          status: 'Active',
        },
        include: {
          images: true,
          shop: true,
        },
        orderBy: {
          totalSales: 'desc',
        },
      }),
    ]);

    const payload = {
      success: true,
      products,
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      top10Products,
    };

    await setCache(cacheKey, payload, 900); // Cache for 15 mins

    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const deleteProductById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    if (!id || isArray(id)) {
      return next(new ValidationError('Product ID is required'));
    }

    const findProductForSeller = await prisma.products.findUnique({
      where: { id: id },
    });

    if (!findProductForSeller) {
      return next(new ValidationError('Product not found'));
    }

    if (findProductForSeller.sellerId !== req.seller?.id) {
      return next(
        new ValidationError('You are not authorized to delete this product'),
      );
    }

    await prisma.products.update({
      where: { id: id },
      data: {
        isDeleted: true,
      },
    });

    await delCacheByPattern('cache:products:*');
    await delCacheByPattern(`cache:product:${id}*`);

    res.status(200).json({
      success: true,
      message: 'Product moved to trash. You can restore it within 24 hours.',
    });
  } catch (error) {
    next(error);
  }
};

export const restoreProduct = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    if (!id || isArray(id)) {
      return next(new ValidationError('Product ID is required'));
    }

    const product = await prisma.products.findUnique({
      where: { id: id },
      include: { images: true },
    });

    if (!product) {
      return next(new ValidationError('Product not found'));
    }

    if (product.sellerId !== req.seller?.id) {
      return next(
        new ValidationError('You are not authorized to restore this product'),
      );
    }

    if (!product.isDeleted) {
      return next(new ValidationError('Product is not in trash'));
    }

    const now = new Date().getTime();
    const deletedTime = new Date(product.updatedAt).getTime();
    const hoursDifference = (now - deletedTime) / (1000 * 60 * 60);

    if (hoursDifference > 24) {
      if (product.images && product.images.length > 0) {
        for (const img of product.images) {
          if (img.file_id) {
            try {
              await imageKit.deleteFile(img.file_id);
            } catch (e) {}
          }
        }
        await prisma.images.deleteMany({
          where: { productId: id },
        });
      }

      await prisma.products.delete({
        where: { id: id },
      });

      return next(
        new ValidationError(
          'Product restoration period of 24 hours has expired. The product has been permanently deleted.',
        ),
      );
    }

    const restoredProduct = await prisma.products.update({
      where: { id: id },
      data: {
        isDeleted: false,
      },
    });

    res.status(200).json({
      success: true,
      message: 'Product restored successfully',
      product: restoredProduct,
    });
  } catch (error) {
    next(error);
  }
};

export const getProductById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    if (!id || isArray(id)) {
      return next(new ValidationError('Product ID is required'));
    }

    const cacheKey = `cache:product:${id}`;
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.status(200).json(cached);
    }

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(id);
    const product = await prisma.products.findFirst({
      where: isObjectId
        ? { OR: [{ id }, { slug: id }], isDeleted: false }
        : { slug: id, isDeleted: false },
      include: {
        images: true,
        shop: {
          include: {
            avatar: true,
            reviews: {
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    avatar: true,
                  },
                },
              },
              orderBy: {
                createdAt: 'desc',
              },
            },
          },
        },
      },
    });

    if (!product) {
      return next(new ValidationError('Product not found'));
    }

    const payload = {
      success: true,
      product,
    };

    await setCache(cacheKey, payload, 1800); // Cache for 30 mins
    // Also cache by product id if queried by slug
    if (product.id && product.id !== id) {
      await setCache(`cache:product:${product.id}`, payload, 1800);
    }

    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
};

export const getFilteredProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const {
      priceRange = [0, 10000],
      categories = [],
      colors = [],
      sizes = [],
      page = 1,
      limit = 12,
      search,
      brand,
      sort,
    } = req.query;

    const parsedPriceRange =
      typeof priceRange === 'string'
        ? priceRange.split(',').map(Number)
        : Array.isArray(priceRange)
        ? priceRange.map(Number)
        : [0, 10000];
    const parsedPage = Number(page) || 1;
    const parsedLimit = Number(limit) || 12;

    const parsedCategories =
      typeof categories === 'string'
        ? categories.split(',').filter(Boolean)
        : Array.isArray(categories)
        ? (categories as string[])
        : [];

    const parsedColors =
      typeof colors === 'string'
        ? colors.split(',').filter(Boolean)
        : Array.isArray(colors)
        ? (colors as string[])
        : [];

    const parsedSizes =
      typeof sizes === 'string'
        ? sizes.split(',').filter(Boolean)
        : Array.isArray(sizes)
        ? (sizes as string[])
        : [];

    const cacheKey = `cache:products:filter:${parsedPage}:${parsedLimit}:${parsedPriceRange.join('-')}:${parsedCategories.sort().join('-')}:${parsedColors.sort().join('-')}:${parsedSizes.sort().join('-')}:${search || ''}:${brand || ''}:${sort || 'default'}`;
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.status(200).json(cached);
    }

    const where: any = {
      isDeleted: false,
      status: 'Active',
    };

    if (
      parsedPriceRange &&
      parsedPriceRange.length === 2 &&
      !isNaN(parsedPriceRange[0]) &&
      !isNaN(parsedPriceRange[1])
    ) {
      where.sale_price = {
        gte: parsedPriceRange[0],
        lte: parsedPriceRange[1],
      };
    }

    if (parsedCategories.length > 0) {
      where.category = { in: parsedCategories };
    }

    if (parsedColors.length > 0) {
      where.colors = { hasSome: parsedColors };
    }

    if (parsedSizes.length > 0) {
      where.sizes = { hasSome: parsedSizes };
    }

    if (search && typeof search === 'string' && search.trim()) {
      const term = search.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { category: { contains: term, mode: 'insensitive' } },
      ];
    }

    if (brand && typeof brand === 'string') {
      where.brand = brand;
    }

    let orderBy: any = { createdAt: 'desc' };
    if (sort === 'price-low-to-high') {
      orderBy = { sale_price: 'asc' };
    } else if (sort === 'price-high-to-low') {
      orderBy = { sale_price: 'desc' };
    } else if (sort === 'top-sales') {
      orderBy = { totalSales: 'desc' };
    }

    const skip = (parsedPage - 1) * parsedLimit;
    const [products, total] = await Promise.all([
      prisma.products.findMany({
        where,
        skip,
        take: parsedLimit,
        include: {
          images: true,
          shop: {
            include: {
              avatar: true,
            },
          },
        },
        orderBy,
      }),
      prisma.products.count({ where }),
    ]);

    const payload = {
      success: true,
      products,
      total,
      totalPages: Math.ceil(total / parsedLimit),
      currentPage: parsedPage,
    };

    await setCache(cacheKey, payload, 600); // 10 mins

    return res.status(200).json(payload);
  } catch (error) {
    return next(error);
  }
};

export const editProduct = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { id } = req.params;
    if (!id || isArray(id)) {
      return next(new ValidationError('Product ID is required'));
    }

    const existingProduct = await prisma.products.findUnique({
      where: { id },
      include: { images: true },
    });

    if (!existingProduct) {
      return next(new ValidationError('Product not found'));
    }

    if (existingProduct.sellerId !== req.seller?.id) {
      return next(
        new ValidationError('You are not authorized to edit this product'),
      );
    }

    const {
      title,
      description,
      detailedDescription,
      tags,
      warranty,
      slug,
      brand,
      cashOnDelivery = 'yes',
      video_url,
      videoUrl,
      category,
      colors = [],
      sizes = [],
      discountCodes,
      discountCode,
      stock,
      sale_price,
      salePrice,
      regular_price,
      regularPrice,
      subCategory,
      customProperties = {},
      images = [],
      specifications = [],
      status = 'Active',
    } = req.body;

    const actualSalePrice = sale_price ?? salePrice;
    const actualRegularPrice = regular_price ?? regularPrice;
    const actualVideoUrl = video_url ?? videoUrl;
    const actualDiscountCode = discountCodes ?? discountCode;

    if (status !== 'Draft') {
      if (
        !title ||
        !description ||
        !detailedDescription ||
        !tags ||
        !warranty ||
        !slug ||
        !category ||
        !subCategory ||
        actualSalePrice === undefined ||
        actualSalePrice === null ||
        actualSalePrice === '' ||
        stock === undefined ||
        stock === null ||
        stock === ''
      ) {
        return next(
          new ValidationError('All required fields must be provided'),
        );
      }
    } else {
      if (!title || !slug) {
        return next(
          new ValidationError('Title and slug are required to save draft'),
        );
      }
    }

    if (slug !== existingProduct.slug) {
      const isSlugExist = await prisma.products.findFirst({
        where: {
          slug,
          NOT: { id },
        },
      });

      if (isSlugExist) {
        return next(
          new ValidationError(
            'Product slug already exists. Please choose another slug!',
          ),
        );
      }
    }

    const parsedSalePrice = actualSalePrice ? parseFloat(actualSalePrice) : 0;
    const parsedRegularPrice = actualRegularPrice
      ? parseFloat(actualRegularPrice)
      : null;
    const parsedStock = stock ? parseInt(stock, 10) : 0;

    const formattedDiscountCodes = Array.isArray(actualDiscountCode)
      ? (actualDiscountCode as string[])
      : actualDiscountCode
        ? [actualDiscountCode as string]
        : [];

    const formattedTags = Array.isArray(tags)
      ? (tags as string[])
      : typeof tags === 'string' && tags.trim() !== ''
        ? tags
            .split(',')
            .map((t: string) => t.trim())
            .filter(Boolean)
        : [];

    const productImages = Array.isArray(images)
      ? images
          .filter((img: any) => img && (img.fileUrl || img.url))
          .map((img: any) => ({
            file_id: img.fileId || img.file_id || '',
            url: img.fileUrl || img.url || '',
          }))
      : [];

    await prisma.images.deleteMany({
      where: { productId: id },
    });

    const updatedProduct = await prisma.products.update({
      where: { id },
      data: {
        title,
        description: description || '',
        detailedDescription: detailedDescription || '',
        tags: formattedTags,
        warranty: warranty || '',
        slug,
        brand: brand || null,
        cashOnDelivery: cashOnDelivery || 'yes',
        video_url: actualVideoUrl || null,
        category: category || '',
        subCategory: subCategory || '',
        colors: Array.isArray(colors) ? (colors as string[]) : [],
        sizes: Array.isArray(sizes) ? (sizes as string[]) : [],
        discountCodes: formattedDiscountCodes,
        stock: parsedStock,
        sale_price: parsedSalePrice,
        regular_price: parsedRegularPrice,
        customProperties: customProperties as any,
        images: {
          create: productImages,
        },
        specifications: Array.isArray(specifications)
          ? (specifications as any)
          : [],
        status: status === 'Draft' ? 'Draft' : 'Active',
      },
      include: {
        images: true,
      },
    });

    await delCacheByPattern('cache:products:*');
    await delCacheByPattern(`cache:product:${id}*`);
    if (updatedProduct.slug) {
      await delCacheByPattern(`cache:product:${updatedProduct.slug}*`);
    }

    return res.status(200).json({
      success: true,
      message:
        status === 'Draft'
          ? 'Product draft updated successfully'
          : 'Product updated successfully',
      product: updatedProduct,
    });
  } catch (error) {
    next(error);
  }
};

export const getOfferProducts = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const {
      priceRange = [0, 10000],
      categories = [],
      colors = [],
      sizes = [],
      page = 1,
      limit = 12,
      search,
      brand,
      sort,
    } = req.query;

    const parsedPriceRange =
      typeof priceRange === 'string'
        ? priceRange.split(',').map(Number)
        : Array.isArray(priceRange)
        ? priceRange.map(Number)
        : [0, 10000];
    const parsedPage = Number(page) || 1;
    const parsedLimit = Number(limit) || 12;

    const parsedCategories =
      typeof categories === 'string'
        ? categories.split(',').filter(Boolean)
        : Array.isArray(categories)
        ? (categories as string[])
        : [];

    const parsedColors =
      typeof colors === 'string'
        ? colors.split(',').filter(Boolean)
        : Array.isArray(colors)
        ? (colors as string[])
        : [];

    const parsedSizes =
      typeof sizes === 'string'
        ? sizes.split(',').filter(Boolean)
        : Array.isArray(sizes)
        ? (sizes as string[])
        : [];

    const cacheKey = `cache:products:offers:${parsedPage}:${parsedLimit}:${parsedPriceRange.join('-')}:${parsedCategories.sort().join('-')}:${parsedColors.sort().join('-')}:${parsedSizes.sort().join('-')}:${search || ''}:${sort || 'default'}`;
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.status(200).json(cached);
    }

    const where: any = {
      isDeleted: false,
      status: 'Active',
      OR: [
        {
          regular_price: { gt: 0 },
        },
        {
          discountCodes: { isEmpty: false },
        },
        {
          ending_date: { not: null },
        },
      ],
    };

    if (
      parsedPriceRange &&
      parsedPriceRange.length === 2 &&
      !isNaN(parsedPriceRange[0]) &&
      !isNaN(parsedPriceRange[1])
    ) {
      where.sale_price = {
        gte: parsedPriceRange[0],
        lte: parsedPriceRange[1],
      };
    }

    if (parsedCategories.length > 0) {
      where.category = { in: parsedCategories };
    }

    if (parsedColors.length > 0) {
      where.colors = { hasSome: parsedColors };
    }

    if (parsedSizes.length > 0) {
      where.sizes = { hasSome: parsedSizes };
    }

    if (search && typeof search === 'string' && search.trim()) {
      const term = search.trim();
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { category: { contains: term, mode: 'insensitive' } },
      ];
    }

    if (brand && typeof brand === 'string') {
      where.brand = brand;
    }

    let orderBy: any = { createdAt: 'desc' };
    if (sort === 'price-low-to-high') {
      orderBy = { sale_price: 'asc' };
    } else if (sort === 'price-high-to-low') {
      orderBy = { sale_price: 'desc' };
    } else if (sort === 'top-sales') {
      orderBy = { totalSales: 'desc' };
    }

    const candidates = await prisma.products.findMany({
      where,
      include: {
        images: true,
        shop: {
          include: {
            avatar: true,
          },
        },
      },
      orderBy,
    });

    const offerProducts = candidates.filter((product) => {
      const hasDiscountPrice =
        product.regular_price != null &&
        product.regular_price > product.sale_price;
      const hasDiscountCodes =
        Array.isArray(product.discountCodes) &&
        product.discountCodes.length > 0;
      const hasOfferDate = product.ending_date != null;
      return hasDiscountPrice || hasDiscountCodes || hasOfferDate;
    });

    const total = offerProducts.length;
    const skip = (parsedPage - 1) * parsedLimit;
    const paginatedProducts = offerProducts.slice(skip, skip + parsedLimit);

    return res.status(200).json({
      success: true,
      products: paginatedProducts,
      total,
      totalPages: Math.ceil(total / parsedLimit) || 1,
      currentPage: parsedPage,
    });
  } catch (error) {
    return next(error);
  }
};

export const getAllShops = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const {
      categories,
      category,
      search,
      page = 1,
      limit = 24,
      sort,
    } = req.query;

    const parsedPage = Number(page) || 1;
    const parsedLimit = Number(limit) || 24;
    const skip = (parsedPage - 1) * parsedLimit;

    const rawCats = categories || category;
    const parsedCategories: string[] =
      typeof rawCats === 'string'
        ? rawCats
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean)
        : Array.isArray(rawCats)
        ? (rawCats as string[]).map((c) => String(c).trim()).filter(Boolean)
        : [];

    const cacheKey = `cache:shops:all:${parsedPage}:${parsedLimit}:${parsedCategories.sort().join('-')}:${search || ''}:${sort || 'default'}`;
    const cached = await getCache(cacheKey);
    if (cached) {
      return res.status(200).json(cached);
    }

    const where: any = {};

    if (parsedCategories.length > 0) {
      where.OR = parsedCategories.map((cat) => ({
        category: { contains: cat, mode: 'insensitive' },
      }));
    }

    if (search && typeof search === 'string' && search.trim()) {
      const term = search.trim();
      const searchConditions = [
        { name: { contains: term, mode: 'insensitive' } },
        { bio: { contains: term, mode: 'insensitive' } },
        { address: { contains: term, mode: 'insensitive' } },
        { category: { contains: term, mode: 'insensitive' } },
      ];

      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchConditions }];
        delete where.OR;
      } else {
        where.OR = searchConditions;
      }
    }

    let orderBy: any = { createdAt: 'desc' };
    if (sort === 'ratings') {
      orderBy = { ratings: 'desc' };
    } else if (sort === 'oldest') {
      orderBy = { createdAt: 'asc' };
    }

    const [shopsList, total] = await Promise.all([
      prisma.shops.findMany({
        where,
        skip,
        take: parsedLimit,
        include: {
          avatar: true,
          reviews: true,
          sellers: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy,
      }),
      prisma.shops.count({ where }),
    ]);

    const enhancedShops = await Promise.all(
      shopsList.map(async (shop) => {
        const followersCount = await prisma.users.count({
          where: {
            following: {
              has: shop.id,
            },
          },
        });

        const totalReviews = shop.reviews?.length || 0;
        const avgRating =
          totalReviews > 0
            ? shop.reviews.reduce((acc, curr) => acc + curr.rating, 0) /
              totalReviews
            : shop.ratings || 0;

        return {
          ...shop,
          followersCount,
          ratings: avgRating,
        };
      }),
    );

    return res.status(200).json({
      success: true,
      shops: enhancedShops,
      total,
      totalPages: Math.ceil(total / parsedLimit) || 1,
      currentPage: parsedPage,
    });
  } catch (error) {
    return next(error);
  }
};

export const getShopById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const id = req.params.id as string;
    if (!id) {
      return next(new ValidationError('Shop ID is required'));
    }

    const shop = await prisma.shops.findUnique({
      where: { id },
      include: {
        avatar: true,
        reviews: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                avatar: true,
              },
            },
          },
        },
        sellers: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        products: {
          where: {
            isDeleted: false,
            status: 'Active',
          },
          include: {
            images: true,
          },
        },
      },
    });

    if (!shop) {
      return next(new ValidationError('Shop not found'));
    }

    const followersCount = await prisma.users.count({
      where: {
        following: {
          has: shop.id,
        },
      },
    });

    return res.status(200).json({
      success: true,
      shop: {
        ...shop,
        followersCount,
      },
    });
  } catch (error) {
    return next(error);
  }
};
