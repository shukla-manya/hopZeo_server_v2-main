const { Op } = require("sequelize");
const { User, Store } = require("../models");

const getAllSellers = async (req, res) => {
  try {
    const {
      page,
      limit,
      search = "",
      status = "",
      verified = "",
      store_id = "",
    } = req.query;
    const whereClause = { role: "vendor" }; // Filter users with role 'vendor'

    // Add search conditions
    if (search) {
      whereClause[Op.or] = [
        { first_name: { [Op.like]: `%${search}%` } },
        { last_name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
      ];
    }

    // Add status filter
    if (status) {
      whereClause.is_active = status === "active";
    }

    // Add verified filter
    if (verified) {
      whereClause.is_verified = verified === "verified";
    }

    const queryOptions = {
      where: whereClause,
      order: [["created_at", "DESC"]],
      attributes: [
        "id",
        "first_name",
        "last_name",
        "email",
        "phone",
        "is_active",
        "is_verified",
      ],
    };

    // Add store_id filter using a join with alias
    if (store_id) {
      queryOptions.include = [
        {
          model: Store,
          as: "stores", // Specify the alias used in User.hasMany
          where: { id: store_id },
          attributes: [], // Exclude store attributes from result
          required: true, // Inner join to only include matching users
        },
      ];
    }

    // Add pagination
    if (page && limit) {
      queryOptions.limit = parseInt(limit, 10);
      queryOptions.offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    }

    const { count, rows: sellers } = await User.findAndCountAll(queryOptions);

    const response = {
      success: true,
      data: {
        sellers,
        pagination: { totalItems: count },
      },
    };

    // Add pagination details to response
    if (page && limit) {
      response.data.pagination.currentPage = parseInt(page, 10);
      response.data.pagination.totalPages = Math.ceil(
        count / parseInt(limit, 10)
      );
    }

    res.json(response);
  } catch (error) {
    console.error("Get sellers error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch sellers",
      error: error.message,
    });
  }
};

module.exports = { getAllSellers };
