// Pure catalogue filtering and sorting helper shared by Baseline and Optimised builds
export function computeCatalogView(products, { search = '', category = 'All', sort = 'default', inStockOnly = false } = {}) {
  if (!Array.isArray(products) || products.length === 0) {
    return [];
  }

  const normalizedSearch = search.trim().toLowerCase();
  const filtered = products.filter((product) => {
    const matchesCategory = category === 'All' || product.category === category;
    const matchesSearch =
      !normalizedSearch ||
      product.name.toLowerCase().includes(normalizedSearch) ||
      product.description.toLowerCase().includes(normalizedSearch);
    const matchesStock = inStockOnly ? product.stock > 0 : true;
    return matchesCategory && matchesSearch && matchesStock;
  });

  const sorted = [...filtered];
  switch (sort) {
    case 'price-asc':
      sorted.sort((a, b) => a.price - b.price);
      break;
    case 'price-desc':
      sorted.sort((a, b) => b.price - a.price);
      break;
    case 'name-asc':
      sorted.sort((a, b) => a.name.localeCompare(b.name));
      break;
    default:
      sorted.sort((a, b) => a.id - b.id);
      break;
  }

  return sorted;
}
