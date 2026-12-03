import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ProductDetails from './ProductDetails'

const testState = vi.hoisted(() => ({
  addToCart: vi.fn().mockResolvedValue({ ok: true }),
  toggleWishlist: vi.fn(),
  navigate: vi.fn(),
  product: {
    id: 'verified-item',
    slug: 'test-product',
    name: 'Test Product',
    description: 'Test description',
    categorySlug: 'gifts',
    image: '/products/test.svg',
    variants: [{ id: 'size', name: 'Size', options: ['Small', 'Large'] }],
    personalization: { enabled: false, fields: [] },
    specialDeliveryType: null,
  },
}))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useParams: () => ({ slug: 'test-product' }),
    useNavigate: () => testState.navigate,
  }
})

vi.mock('../data/products', () => ({
  retryCatalogLoad: vi.fn(),
  useCatalogSnapshot: () => ({ products: [testState.product], status: 'ready', message: '' }),
  catalogLoadState: { status: 'ready' },
  getProductBySlug: () => testState.product,
  products: [testState.product],
}))

vi.mock('../data/catalogConfig', () => ({
  catalogConfig: { allowsOrderSubmission: true },
  getCatalogAvailability: () => ({ status: 'in-stock' }),
  getCatalogPrice: () => ({ amount: 100, currency: 'NGN', isSample: false }),
}))

vi.mock('../hooks/useAppState', () => ({
  useCart: () => ({ addToCart: testState.addToCart }),
  useWishlist: () => ({
    isWishlisted: () => false,
    toggleWishlist: testState.toggleWishlist,
  }),
}))

vi.mock('../components/seo/SEO', () => ({ default: () => null }))
vi.mock('../components/seo/Breadcrumbs', () => ({ default: () => null }))
vi.mock('../components/seo/ProductStructuredData', () => ({ default: () => null }))
vi.mock('../components/product/ProductGallery', () => ({ default: () => null }))
vi.mock('../components/product/ProductInfo', () => ({ default: () => null }))
vi.mock('../components/product/ProductVariants', () => ({
  default: ({ onSelect }) => (
    <button type="button" onClick={() => onSelect('Size', 'Large')}>
      Choose Large
    </button>
  ),
}))
vi.mock('../components/product/ProductPersonalization', () => ({ default: () => null }))
vi.mock('../components/product/ProductDelivery', () => ({ default: () => null }))
vi.mock('../components/product/ProductDescription', () => ({ default: () => null }))
vi.mock('../components/product/ProductReviews', () => ({ default: () => null }))
vi.mock('../components/product/RelatedProducts', () => ({ default: () => null }))

function renderDetails() {
  return render(
    <MemoryRouter initialEntries={['/product/test-product']}>
      <ProductDetails />
    </MemoryRouter>,
  )
}

describe('ProductDetails purchase actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    testState.addToCart.mockResolvedValue({ ok: true })
  })

  it('adds the selected variant and quantity through the existing cart provider', () => {
    renderDetails()
    fireEvent.click(screen.getByRole('button', { name: 'Choose Large' }))
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add to Cart' }))

    expect(testState.addToCart).toHaveBeenCalledOnce()
    expect(testState.addToCart).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: 'verified-item',
        quantity: 2,
        selectedVariants: { Size: 'Large' },
      }),
    )
    expect(testState.navigate).not.toHaveBeenCalled()
  })

  it('blocks repeated Buy Now clicks while preserving existing cart behavior', async () => {
    renderDetails()
    fireEvent.click(screen.getByRole('button', { name: 'Choose Large' }))
    const buyNow = screen.getByRole('button', { name: 'Buy Now' })

    fireEvent.click(buyNow)
    fireEvent.click(buyNow)

    expect(testState.addToCart).toHaveBeenCalledOnce()
    expect(testState.addToCart).toHaveBeenCalledWith(
      expect.objectContaining({
        quantity: 1,
        selectedVariants: { Size: 'Large' },
      }),
    )
    await waitFor(() => expect(testState.navigate).toHaveBeenCalledOnce())
    expect(testState.navigate).toHaveBeenCalledWith('/checkout')
  })
})
