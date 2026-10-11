import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import ProductImage from '../common/ProductImage'

export default function ProductGallery({ product, images }) {
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [isLightboxOpen, setIsLightboxOpen] = useState(false)
  const lightboxRef = useRef(null)
  const previousFocusRef = useRef(null)

  const imageCount = images.length
  const hasMultipleImages = imageCount > 1
  const currentImage = images[selectedIndex] || null

  const goToPrevious = useCallback(() => {
    setSelectedIndex((prev) => (prev <= 0 ? imageCount - 1 : prev - 1))
  }, [imageCount])

  const goToNext = useCallback(() => {
    setSelectedIndex((prev) => (prev >= imageCount - 1 ? 0 : prev + 1))
  }, [imageCount])

  const openLightbox = useCallback(() => {
    previousFocusRef.current = document.activeElement
    setIsLightboxOpen(true)
  }, [])

  const closeLightbox = useCallback(() => {
    setIsLightboxOpen(false)
    if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
      previousFocusRef.current.focus()
    }
  }, [])

  useEffect(() => {
    if (!isLightboxOpen) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        closeLightbox()
      } else if (event.key === 'ArrowLeft') {
        goToPrevious()
      } else if (event.key === 'ArrowRight') {
        goToNext()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    document.body.style.overflow = 'hidden'

    const lightboxElement = lightboxRef.current
    if (lightboxElement) {
      const focusable = lightboxElement.querySelector(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      )
      if (focusable) {
        focusable.focus()
      }
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
  }, [isLightboxOpen, closeLightbox, goToPrevious, goToNext])

  if (!currentImage) {
    return (
      <figure className="product-gallery">
        <div className="product-gallery-main">
          <div className="product-gallery-placeholder">
            <ImageOff size={40} aria-hidden="true" />
            <span>No image available for {product.name}</span>
          </div>
        </div>
      </figure>
    )
  }

  return (
    <figure className="product-gallery">
      <div className="product-gallery-main">
        <button
          type="button"
          className="product-gallery-viewer"
          onClick={openLightbox}
          aria-label={`View larger image of ${product.name}: ${currentImage.alt}`}
        >
          <ProductImage
            src={currentImage.src}
            alt={currentImage.alt}
            loading="eager"
          />
        </button>
        {hasMultipleImages && (
          <>
            <button
              type="button"
              className="product-gallery-nav product-gallery-nav--prev"
              onClick={goToPrevious}
              aria-label="Previous image"
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="product-gallery-nav product-gallery-nav--next"
              onClick={goToNext}
              aria-label="Next image"
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
            <span className="product-gallery-counter" aria-hidden="true">
              {selectedIndex + 1} / {imageCount}
            </span>
          </>
        )}
      </div>
      {hasMultipleImages && (
        <div
          className="product-gallery-thumbnails"
          role="group"
          aria-label="Product image thumbnails"
        >
          {images.map((image, index) => (
            <button
              key={image.src}
              type="button"
              className="product-gallery-thumbnail"
              onClick={() => setSelectedIndex(index)}
              aria-pressed={index === selectedIndex}
              aria-label={`View image ${index + 1}: ${image.alt}`}
            >
              <ProductImage src={image.src} alt={image.alt} loading="lazy" />
            </button>
          ))}
        </div>
      )}
      {isLightboxOpen && (
        <div
          className="product-lightbox-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeLightbox()
            }
          }}
        >
          <div className="product-lightbox" ref={lightboxRef} role="dialog" aria-modal="true" aria-label={`Enlarged image of ${product.name}`}>
            <button
              type="button"
              className="icon-button product-lightbox-close"
              onClick={closeLightbox}
              aria-label="Close image viewer"
            >
              <X size={20} aria-hidden="true" />
            </button>
            <div className="product-lightbox-content">
              {hasMultipleImages && (
                <button
                  type="button"
                  className="product-gallery-nav product-lightbox-nav--prev"
                  onClick={goToPrevious}
                  aria-label="Previous image"
                >
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
              )}
            <div className="product-lightbox-image">
              <ProductImage
                src={currentImage.src}
                alt={currentImage.alt}
                loading="eager"
              />
            </div>
              {hasMultipleImages && (
                <button
                  type="button"
                  className="product-gallery-nav product-lightbox-nav--next"
                  onClick={goToNext}
                  aria-label="Next image"
                >
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              )}
            </div>
            {hasMultipleImages && (
              <span className="product-lightbox-counter" aria-hidden="true">
                {selectedIndex + 1} / {imageCount}
              </span>
            )}
          </div>
        </div>
      )}
    </figure>
  )
}