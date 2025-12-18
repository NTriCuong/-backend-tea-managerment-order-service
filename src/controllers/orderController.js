import {getOrderById, postOrder} from '../models/orderModels.js';

const createOrder = async (req, res)=>{
    try {
    const data = req.body;
    // postOrder nên return { orderCode } hoặc { orderCode, createdItems }
    const result = await postOrder(data);
    return res.status(201).json({
      message: "Tạo đơn hàng thành công",
      orderCode: result.orderCode, // đúng
    });
  } catch (error) {
    console.log("Error in create order:", error);
    return res.status(500).json({ message: "Server error: " + error.message });
  }
}
const findOrderById = async(req, res)=>{
   try {
    const { orderCode } = req.params; //lấy từ params
    const invoice = await getOrderById(orderCode); // ✅ model get invoice theo orderCode
    if (!invoice) {
      return res.status(404).json({ message: "Order not found" });
    }
    return res.status(200).json(invoice);
  } catch (error) {
    console.log("Error in find order:", error);
    return res.status(500).json({ message: "Server error: " + error.message });
  }
}
export { createOrder, findOrderById };