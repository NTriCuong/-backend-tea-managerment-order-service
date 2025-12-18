import pool from "../config/config.js";

// lấy thông tin hoá đơn
const getOrderById = async (orderCode) => {
  // 1) Header
  const [orderRows] = await pool.query(`
    SELECT
      o.Order_code,
      o.Create_at,
      o.Branch_id,
      b.Adress AS branchAddress,
      o.Create_by_staff AS staffCode,
      s.Full_name AS staffName
    FROM ORDERS o
    LEFT JOIN BRANCHS b ON o.Branch_id = b.Branch_id
    LEFT JOIN STAFFS s ON o.Create_by_staff = s.Staff_code
    WHERE o.Order_code = ?
    LIMIT 1
  `, [orderCode]);

  if (!orderRows.length) return null;
  const o = orderRows[0];

  // 2) Items
  const [itemRows] = await pool.query(`
    SELECT
      oi.Item_id,
      p.Name AS name,
      oi.Quality AS quantityCups,
      ps.Price AS basePrice,
      sz.Name AS size,
      sz.Volume AS volume
    FROM ORDER_ITEMS oi
    JOIN PRODUCTS p ON oi.Product_code = p.Product_code
    JOIN PRODUCTS_SIZES ps ON oi.Size_product_id = ps.Size_product_id
    JOIN SIZES sz ON ps.Size_id = sz.Size_id
    WHERE oi.Order_code = ?
    ORDER BY oi.Item_id ASC
  `, [orderCode]);

  const itemIds = itemRows.map(x => x.Item_id);
  let toppingRows = [];
  if (itemIds.length) {
    const placeholders = itemIds.map(() => "?").join(",");
    [toppingRows] = await pool.query(
      `
      SELECT
        to1.Order_item_id AS itemId,
        t.Name AS name,
        to1.Quality AS quantity,
        t.Price AS price
      FROM TOPPING_ORDER to1
      JOIN TOPPINGS t ON to1.Topping_id = t.Topping_id
      WHERE to1.Order_item_id IN (${placeholders})
      ORDER BY to1.Order_item_id, t.Name
      `,
      itemIds
    );
  }

  // group toppings by itemId
  const tpMap = new Map();
  for (const tp of toppingRows) {
    if (!tpMap.has(tp.itemId)) tpMap.set(tp.itemId, []);
    tpMap.get(tp.itemId).push({ name: tp.name, quantity: tp.quantity, price: Number(tp.price) });
  }

  // build items + totals
  let totalCups = 0;
  let totalAmount = 0;

  const items = itemRows.map((it) => {
    const toppings = tpMap.get(it.Item_id) || [];
    const basePrice = Number(it.basePrice);
    const quantityCups = Number(it.quantityCups);

    const toppingTotalPerCup = toppings.reduce((sum, t) => sum + t.price * Number(t.quantity), 0);
    const unitPrice = basePrice + toppingTotalPerCup;
    const priceItem = unitPrice * quantityCups;

    totalCups += quantityCups;
    totalAmount += priceItem;

    return {
      name: it.name,
      size: it.size,
      volume: it.volume,
      quantityCups,
      basePrice,
      toppings,
      priceItem
    };
  });

  return {
    order: {
      orderCode: o.Order_code,
      createdAt: o.Create_at,
      branch: { branchId: o.Branch_id, address: o.branchAddress },
      staff: { staffCode: o.staffCode, fullName: o.staffName }
    },
    items,
    summary: { totalCups, totalAmount }
  };
};
const postOrder = async(orderData)=>{
    const { createByStaff, branchId, items } = orderData || {};

  if (!createByStaff || !branchId) {
    throw new Error("Thiếu createByStaff hoặc branchId");
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Đơn hàng phải có ít nhất 1 item");
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // 1) tạo ORDERS (Order_code tự sinh bằng trigger)
    await conn.query(
      `INSERT INTO ORDERS (Create_by_staff, Branch_id) VALUES (?, ?)`,
      [createByStaff, branchId]
    );

    // Lấy Order_code vừa tạo (do trigger nên không có insertId)
    // Trong transaction, SELECT MAX() sẽ thấy chính bản ghi vừa insert của bạn.
    const [[orderRow]] = await conn.query(
      `SELECT MAX(Order_code) AS orderCode FROM ORDERS`
    );
    const orderCode = orderRow?.orderCode;
    if (!orderCode) throw new Error("Không lấy được Order_code sau khi tạo");

    // 2) tạo items + topping theo item
    const createdItems = [];

    for (const it of items) {
      const productCode = it?.productCode;
      const sizeProductId = it?.sizeProductId;
      const quantityCups = it?.quantityCups;

      if (!productCode || !sizeProductId || !quantityCups) {
        throw new Error("Item thiếu productCode/sizeProductId/quantityCups");
      }

      await conn.query(
        `INSERT INTO ORDER_ITEMS (Order_code, Product_code, Quality, Size_product_id)
         VALUES (?, ?, ?, ?)`,
        [orderCode, productCode, quantityCups, sizeProductId]
      );

      // Lấy Item_id vừa tạo của chính order này
      const [[itemRow]] = await conn.query(
        `SELECT MAX(Item_id) AS itemId
         FROM ORDER_ITEMS
         WHERE Order_code = ?`,
        [orderCode]
      );
      const itemId = itemRow?.itemId;
      if (!itemId) throw new Error("Không lấy được Item_id sau khi tạo item");

      // Insert toppings (nếu có)
      if (Array.isArray(it.toppings) && it.toppings.length > 0) {
        for (const tp of it.toppings) {
          const toppingId = tp?.toppingId;
          const tpQty = tp?.quantity;

          if (!toppingId || !tpQty) {
            throw new Error("Topping thiếu toppingId/quantity");
          }

          await conn.query(
            `INSERT INTO TOPPING_ORDER (Order_item_id, Topping_id, Quality)
             VALUES (?, ?, ?)`,
            [itemId, toppingId, tpQty]
          );
        }
      }

      createdItems.push({ itemId, productCode, sizeProductId, quantityCups });
    }

    await conn.commit();

    // Model tạo đơn hàng: trả về mã đơn + items (FE/Controller dùng tiếp)
    return { orderCode, createdItems };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

export {getOrderById, postOrder}