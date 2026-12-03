import express from 'express';

import { getProducts, addProduct, getProductById, updateProduct, deleteProduct } from '../controllers/productsController.js';

const router = express.Router();

router.route('/products')
.get(getProducts)
.post(addProduct);

router.route('/products/:id')
.get(getProductById)
.patch(updateProduct)
.delete(deleteProduct);

export default router;