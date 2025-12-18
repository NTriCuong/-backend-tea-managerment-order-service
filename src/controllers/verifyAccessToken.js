import jwt from "jsonwebtoken";
import dotenv from "dotenv";
dotenv.config();
const verifyAccessToken = (req, res, next) => {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ message: "Thiếu access token" });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    return next();
  } catch (err) {
    return res.status(401).json({ message: "Token không hợp lệ hoặc hết hạn", error: err.message });
  }
};
const requireAdminOrManager = (req, res, next) => {
  if (req.user?.role !== "Admin" && req.user?.role !== "Quản Lý" ) return res.status(403).json({ message: "Chỉ admin và quản lý được phép" });
  next();
};
const requireStaff = (req, res, next) => {
  console.log("req.user::",req.user.role);
  
  if (req.user?.role !== "Nhân Viên" && req.user?.role !== "Admin" && req.user?.role !== "Quản Lý" ) return res.status(403).json({ message: " permision " });
  next();
};
export{verifyAccessToken, requireAdminOrManager, requireStaff}