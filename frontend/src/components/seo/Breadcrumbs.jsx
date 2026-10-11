import { Link } from 'react-router-dom'

export default function Breadcrumbs({ items }) {
  const breadcrumbItems = Array.isArray(items) ? items : []

  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb" role="navigation">
      <ol className="breadcrumb-list" itemScope itemType="https://schema.org/BreadcrumbList">
        {breadcrumbItems.map((item, index) => (
          <li key={item.path || index} className="breadcrumb-item" itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem">
            {index < breadcrumbItems.length - 1 ? (
              <Link to={item.path} className="breadcrumb-link" itemProp="item">
                <span itemProp="name">{item.label}</span>
                <meta itemProp="position" content={index + 1} />
              </Link>
            ) : (
              <span className="breadcrumb-current" itemProp="item">
                <span itemProp="name">{item.label}</span>
                <meta itemProp="position" content={index + 1} />
              </span>
            )}
            {index < breadcrumbItems.length - 1 && (
              <span className="breadcrumb-separator" aria-hidden="true">
                /
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
