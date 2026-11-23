import { Router } from 'express';
import {
  userRegistration,
  verifyUserAccount,
  loginUser,
  userForgetPassword,
  verifyForgetPasswordOtp,
  resetUserPassword,
  refreshToken,
  getUser,
  registerSeller,
  verifySellerAccount,
  createShop,
  createStripeConnectAccountLink,
  loginSeller,
  getSeller,
  sellerForgetPassword,
  resetSellerPassword,
  getAllShops,
  getShopById,
  addShippingAddress,
  getShippingAddresses,
  updateShippingAddress,
  deleteShippingAddress,
  updateUserProfile,
  uploadUserAvatar,
  changeUserPassword,
  getUserOrders,
  logoutUser,
  logoutSeller,
  updateShopProfile,
  checkReviewEligibility,
  addReview,
  toggleFollowShop,
} from '../controller/auth.controller';
import { isAuthenticated } from '../../../../packages/middleware/isAuthenticated.middleware';

const router = Router();

router.post('/register', userRegistration);
router.post('/verify', verifyUserAccount);
router.post('/login', loginUser);
router.post('/forgot-password', userForgetPassword);
router.post('/verify-forgot-password-otp', verifyForgetPasswordOtp);
router.post('/reset-password', resetUserPassword);
router.post('/refresh-token', refreshToken);

router.get('/logged-in-user', isAuthenticated, getUser);

// seller routes

router.post('/login-seller', loginSeller);
router.get('/logged-in-seller', isAuthenticated, getSeller);

router.post('/register-seller', registerSeller);
router.post('/verify-seller', verifySellerAccount);
router.post('/create-shop', createShop);
router.post(
  '/create-stripe-connect-account-link',
  createStripeConnectAccountLink,
);
router.post('/forgot-password-seller', sellerForgetPassword);
router.post('/reset-password-seller', resetSellerPassword);
router.post('/seller-forgot-password', sellerForgetPassword);
router.post('/seller-reset-password', resetSellerPassword);

router.get("/get-all-shops", getAllShops);
router.get("/get-shop/:id", getShopById);

router.post('/add-address', isAuthenticated, addShippingAddress);
router.get('/get-addresses', isAuthenticated, getShippingAddresses);
router.put('/update-address/:id', isAuthenticated, updateShippingAddress);
router.delete('/delete-address/:id', isAuthenticated, deleteShippingAddress);
router.put('/update-profile', isAuthenticated, updateUserProfile);
router.post('/upload-avatar', isAuthenticated, uploadUserAvatar);
router.put('/update-shop-profile', isAuthenticated, updateShopProfile);
router.put('/change-password', isAuthenticated, changeUserPassword);
router.get('/get-user-orders', isAuthenticated, getUserOrders);
router.get(
  '/check-review-eligibility',
  isAuthenticated,
  checkReviewEligibility,
);
router.post('/add-review', isAuthenticated, addReview);
router.put('/toggle-follow-shop', isAuthenticated, toggleFollowShop);
router.get('/logout', logoutUser);
router.post('/logout', logoutUser);
router.get('/logout-seller', logoutSeller);
router.post('/logout-seller', logoutSeller);

export default router;
