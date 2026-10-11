export default function HeroMedia({ className = '', ...props }) {
  return (
    <div className={`hero-media ${className}`} role="img" aria-label="JOJO HUB marketplace showcasing gifts, flowers, fashion accessories, and personalized products">
      <picture>
        <source media="(max-width: 768px)" srcSet="/hero-mobile.svg" type="image/svg+xml" />
        <img
          src="/hero-desktop.svg"
          alt="Curated selection of gifts including flower bouquet, teddy bear, handbag, shoes, and mug representing JOJO HUB marketplace variety"
          {...props}
          className="hero-image"
        />
      </picture>
    </div>
  )
}