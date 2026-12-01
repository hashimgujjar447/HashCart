'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronRight,
  FolderPlus,
  Loader2,
  Plus,
  Search,
  Tags,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axiosInstance from '@/app/utils/axiosInstance';

interface CategoriesResponse {
  categories: string[];
  subCategories: Record<string, string[]>;
}

const CategoriesPage = () => {
  const queryClient = useQueryClient();

  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategorySubs, setNewCategorySubs] = useState('');
  const [subInputs, setSubInputs] = useState<Record<string, string>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const { data, isLoading } = useQuery<CategoriesResponse>({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await axiosInstance.get('/product/get-categories');
      return res.data;
    },
  });

  const categories = useMemo(() => data?.categories || [], [data]);
  const subCategoriesMap = useMemo(() => data?.subCategories || {}, [data]);

  const filteredCategories = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((cat) => {
      if (cat.toLowerCase().includes(q)) return true;
      const subs = subCategoriesMap[cat] || [];
      return subs.some((sub) => sub.toLowerCase().includes(q));
    });
  }, [categories, subCategoriesMap, searchTerm]);

  const createCategoryMutation = useMutation({
    mutationFn: async (payload: {
      category: string;
      subCategories: string[];
    }) => {
      const res = await axiosInstance.post('/product/create-category', payload);
      return res.data;
    },
    onSuccess: (res) => {
      queryClient.setQueryData(['categories'], {
        categories: res.categories,
        subCategories: res.subCategories,
      });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setNewCategoryName('');
      setNewCategorySubs('');
      setStatusBanner({
        type: 'success',
        text: res.message || 'Category created successfully.',
      });
    },
    onError: (err: any) => {
      setStatusBanner({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to create category.',
      });
    },
  });

  const addSubCategoryMutation = useMutation({
    mutationFn: async (payload: { category: string; subCategory: string }) => {
      const res = await axiosInstance.post('/product/add-subcategory', payload);
      return res.data;
    },
    onSuccess: (res) => {
      queryClient.setQueryData(['categories'], {
        categories: res.categories,
        subCategories: res.subCategories,
      });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setSubInputs((prev) => ({ ...prev, [res.category]: '' }));
      setStatusBanner({
        type: 'success',
        text: res.message || 'Subcategory added successfully.',
      });
    },
    onError: (err: any) => {
      setStatusBanner({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to add subcategory.',
      });
    },
  });

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);

    const category = newCategoryName.trim();
    if (!category) {
      setStatusBanner({ type: 'error', text: 'Category name is required.' });
      return;
    }

    const parsedSubs = newCategorySubs
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    createCategoryMutation.mutate({
      category,
      subCategories: parsedSubs,
    });
  };

  const handleAddSubCategory = (cat: string) => {
    setStatusBanner(null);
    const val = (subInputs[cat] || '').trim();
    if (!val) {
      setStatusBanner({
        type: 'error',
        text: `Enter a subcategory name for "${cat}".`,
      });
      return;
    }

    addSubCategoryMutation.mutate({
      category: cat,
      subCategory: val,
    });
  };

  return (
    <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-6 text-white space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Categories & Subcategories
          </h1>
          <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-1">
            <Link
              href="/dashboard"
              className="hover:text-blue-400 transition-colors"
            >
              Dashboard
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-slate-200">Categories</span>
          </div>
        </div>

        <Link
          href="/dashboard/create-product"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors w-fit"
        >
          <Plus className="w-4 h-4" />
          <span>Create Product</span>
        </Link>
      </div>

      {statusBanner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            statusBanner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Create New Category Card */}
      <form
        onSubmit={handleCreateCategory}
        className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
          <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <FolderPlus className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">
              Create New Category
            </h2>
            <p className="text-xs text-slate-400">
              Add a new store/product category and optional initial subcategories.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Category Name *
            </label>
            <input
              type="text"
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="e.g., Pet Supplies"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0b1120] border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Initial Subcategories (optional, comma-separated)
            </label>
            <input
              type="text"
              value={newCategorySubs}
              onChange={(e) => setNewCategorySubs(e.target.value)}
              placeholder="e.g., Dog Food, Cat Toys, Grooming"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0b1120] border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={createCategoryMutation.isPending}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {createCategoryMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>Create</span>
            </button>
          </div>
        </div>
      </form>

      {/* Search & Existing Categories List */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
            <Tags className="w-4 h-4 text-blue-400" />
            <span>Existing Categories ({categories.length})</span>
          </h2>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search category or subcategory..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-36 rounded-2xl bg-[#0f172a] border border-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : filteredCategories.length === 0 ? (
          <div className="bg-[#0f172a] border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
            No matching categories found.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredCategories.map((cat) => {
              const subs = subCategoriesMap[cat] || [];
              const inputValue = subInputs[cat] || '';
              return (
                <div
                  key={cat}
                  className="bg-[#0f172a] border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h3 className="text-base font-bold text-white">{cat}</h3>
                      <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                        {subs.length} {subs.length === 1 ? 'subcategory' : 'subcategories'}
                      </span>
                    </div>

                    {subs.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {subs.map((sub) => (
                          <span
                            key={sub}
                            className="px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700/80 text-xs text-slate-200"
                          >
                            {sub}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 italic">
                        No subcategories yet — add one below.
                      </p>
                    )}
                  </div>

                  {/* Inline Add Subcategory */}
                  <div className="pt-3 border-t border-slate-800/80 flex items-center gap-2">
                    <input
                      type="text"
                      value={inputValue}
                      onChange={(e) =>
                        setSubInputs((prev) => ({
                          ...prev,
                          [cat]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSubCategory(cat);
                        }
                      }}
                      placeholder={`Add subcategory to ${cat} (comma-separated)...`}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#0b1120] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddSubCategory(cat)}
                      disabled={addSubCategoryMutation.isPending}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-blue-600 border border-slate-700 hover:border-blue-500 text-xs font-semibold text-white transition-colors flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default CategoriesPage;
