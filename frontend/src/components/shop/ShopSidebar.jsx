export default function ShopSidebar({ children }) {
  return (
    <aside className="shop-sidebar" aria-label="Product filters">
      <h2 className="shop-sidebar-title">Filters</h2>
      {children}
    </aside>
  )
}