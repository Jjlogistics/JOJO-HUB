import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ProductDetails from './ProductDetails'

const testState = vi.hoisted(() => ({
  addToCart: vi.fn().mockResolvedValue({ ok: true }),
  toggleWishlist: vi.fn(),
  navigate: vi.fn(),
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
  useCatalogSnapshot: () => ({
    products: [testState.product],
    status: 'ready',
    message: '',
  }),
  catalogLoadState: { status: 'ready' },
  getProductBySlug: () => testState.product,
  products: [testState.product],
}))

vi.mock('../data/catalogConfig', () => ({
  catalogConfig: { allowsOrderSubmission: false, allowsPayment: false },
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
  default: ({ variants, onSelect }) => (
    <div data-testid="product-variants">
      {variants.map((v) => (
        <div key={v.id} data-testid={`variant-group-${v.name}`}>
          {v.options.map((o) => {
            const id = typeof o === 'string' ? o : o.id || o.label
            return (
              <button
                key={id}
                data-testid={`variant-option-${v.name}-${id}`}
                onClick={() => onSelect(v.name, id)}
                disabled={typeof o === 'object' && o.available === false}
              >
                {id}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  ),
}))
vi.mock('../components/product/ProductPersonalization', () => ({ default: () => null }))
vi.mock('../components/product/ProductDelivery', () => ({ default: () => null }))
vi.mock('../components/product/ProductDescription', () => ({ default: () => null }))
vi.mock('../components/product/ProductReviews', () => ({ default: () => null }))
vi.mock('../components/product/RelatedProducts', () => ({ default: () => null }))

function renderDetails(productOverrides = {}) {
  testState.product = {
    id: 'verified-item',
    slug: 'test-product',
    name: 'Test Product',
    description: 'Test description',
    categorySlug: 'gifts',
    image: '/products/test.svg',
    variants: [
      {
        id: 'size',
        name: 'Size',
        required: true,
        options: [
          { id: 'small', label: 'Small', status: 'active', priceVerified: true, available: true },
          { id: 'large', label: 'Large', status: 'active', priceVerified: true, available: false },
        ],
      },
    ],
    personalization: { enabled: false, fields: [] },
    specialDeliveryType: null,
    ...productOverrides,
  }
  return render(
    <MemoryRouter initialEntries={['/product/test-product']}>
      <ProductDetails />
    </MemoryRouter>,
  )
}

describe('ProductDetails variant selection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    testState.addToCart.mockResolvedValue({ ok: true })
  })

  it('allows selecting an available variant', () => {
    renderDetails()
    fireEvent.click(screen.getByTestId('variant-option-Size-small'))

    expect(screen.getByTestId('variant-option-Size-small')).toBeInTheDocument()
  })

  it('rejects unavailable variant option', () => {
    renderDetails()
    const unavailableOption = screen.getByTestId('variant-option-Size-large')
    expect(unavailableOption).toBeDisabled()
  })

  it('includes selected variant in add to cart payload', async () => {
    renderDetails()
    fireEvent.click(screen.getByTestId('variant-option-Size-small'))
    fireEvent.click(screen.getByRole('button', { name: 'Add to Cart' }))

    await waitFor(() =>
      expect(testState.addToCart).toHaveBeenCalledWith(
        expect.objectContaining({
          selectedVariants: { Size: 'small' },
        }),
      ),
    )
  })

  it('blocks add to cart when required variant is not selected', () => {
    renderDetails()
    fireEvent.click(screen.getByRole('button', { name: 'Add to Cart' }))

    expect(testState.addToCart).not.toHaveBeenCalled()
    expect(screen.getByText(/review the highlighted fields/i)).toBeInTheDocument()
  })
})
