import fs from 'fs';


let products = fs.readFileSync("./product.json", "utf-8");

let productsData = JSON.parse(products);


// get all products

export const getProducts = (req, res) => {
  try {
    res.status(200).json({
      status: "success",
      data: productsData,
    });
  } catch (err) {
    res.status(500).json({
      status: "failed",
      message: "failed to get products",
    });
  }
};

// api to add a new product

export const addProduct = (req, res) => {
  // generate a seperate id for each product that is to be pushed to the custom data base

  let id = productsData.length + 1;

  let newProduct = Object.assign({ id }, req.body);
  productsData.push(newProduct);

  console.log(productsData);

  fs.writeFile("./product.json", JSON.stringify(productsData), (err) => {
    if (err) {
      res.status(500).json({
        status: "failed",
        message: "failed to create product",
      });
    } else {
      res.status(201).json({
        status: "success",
        data: newProduct,
      });
    }
  });
};

// api to get a single product by id

export const getProductById = (req, res) => {
  try {
    let id = req.params.id;
    let product = productsData.find((el) => el.id == id);

    if (!product) {
      return res.status(404).json({
        status: "failed",
        message: "Product not found",
      });
    }

    res.status(200).json({
      status: "success",
      data: product,
    });
  } catch (err) {
    res.status(500).json({
      status: "failed",
      message: "failed to get product",
    });
  }
};

// creating an update API

export const updateProduct = (req, res) => {
  try {
    let productIndex = productsData.findIndex((el) => el.id == req.params.id);

    if (productIndex === -1) {
      return res.status(404).json({
        status: "Failed",
        message: "Product not found",
      });
    }

    // merge what is to be updated from the gotten index to the request body

    Object.assign(productsData[productIndex], req.body);

    fs.writeFile("./product.json", JSON.stringify(productsData), (err) => {
      if (err) {
        return res.status(500).json({
          status: "Failed",
          message: "Failed to update product",
        });
      } else {
        res.status(200).json({
          status: "success",
          message: "Product updated successfully",
          data: productsData[productIndex],
        });
      }
    });
  } catch (err) {
    res.status(500).json({
      status: "Failed",
      message: "internal server error",
    });
  }
};

// delete a product by ID

export const deleteProduct = (req, res) => {
  try {
    const productIndex = productsData.findIndex((p) => p.id == req.params.id);
    if (productIndex === -1) {
      return res.status(404).json({
        status: "Failed",
        message: "Product not found",
      });
    }
    productsData.splice(productIndex, 1);
    fs.writeFile("./product.json", JSON.stringify(productsData), (err) => {
      if (err) {
        return res.status(500).json({
          status: "Failed",
          message: "Error occurred while deleting product",
        });
      }
      res.status(200).json({
        status: "success",
        message: "Product deleted successfully",
      });
    });
  } catch (error) {
    res.status(500).json({
      status: "Failed",
      message: `internal server error occurred ${error}`,
    });
  }
};
