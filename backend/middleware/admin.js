const isAdmin = (req, res, next) => {
    res.send("Admin middleware is working");
    next();
};

export default isAdmin;