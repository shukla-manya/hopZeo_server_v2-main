// utils/pagination.js
module.exports = function buildPagination(page = 1, limit = 10, total = 0) {
  const currentPage = parseInt(page, 10) || 1;
  const perPage = parseInt(limit, 10) || 10;
  const totalPages = Math.max(Math.ceil(total / perPage), 1);
  return { currentPage, totalPages, totalItems: total, itemsPerPage: perPage };
};
