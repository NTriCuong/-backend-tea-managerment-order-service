import {verifyAccessToken, requireAdminOrManager, requireStaff} from '../controllers/verifyAccessToken.js';
import { createOrder, findOrderById } from '../controllers/orderController.js';
import express from 'express';

const router=express.Router();

router.post("/",verifyAccessToken,  requireStaff, createOrder);
router.get("/:orderCode",verifyAccessToken, requireAdminOrManager, findOrderById);
export default router;