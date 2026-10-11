export default function ProductImage({
  src,
  alt,
  className = '',
  loading = 'lazy',
  ...props
}) {
  return (
    <picture>
      <img
        src={src}
        alt={alt}
        className={`product-image ${className}`}
        loading={loading}
        {...props}
      />
    </picture>
  )
}