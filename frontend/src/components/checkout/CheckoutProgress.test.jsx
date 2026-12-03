import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CheckoutProgress from './CheckoutProgress'

describe('CheckoutProgress', () => {
  it('renders two steps when no special delivery items', () => {
    render(
      <CheckoutProgress
        hasSpecialDelivery={false}
        deliverySubmitted={false}
        specialDeliveryEvaluated={false}
        canReviewOrder={false}
      />
    )

    const steps = screen.getAllByRole('listitem')
    expect(steps).toHaveLength(2)

    expect(screen.getByText('Delivery Address')).toBeInTheDocument()
    expect(screen.getByText('Review Order')).toBeInTheDocument()
    expect(screen.queryByText('Special Delivery')).not.toBeInTheDocument()
  })

  it('renders three steps when special delivery items exist', () => {
    render(
      <CheckoutProgress
        hasSpecialDelivery={true}
        deliverySubmitted={false}
        specialDeliveryEvaluated={false}
        canReviewOrder={false}
      />
    )

    const steps = screen.getAllByRole('listitem')
    expect(steps).toHaveLength(3)

    expect(screen.getByText('Delivery Address')).toBeInTheDocument()
    expect(screen.getByText('Special Delivery')).toBeInTheDocument()
    expect(screen.getByText('Review Order')).toBeInTheDocument()
  })

  it('marks Delivery Address as current when not submitted', () => {
    render(
      <CheckoutProgress
        hasSpecialDelivery={false}
        deliverySubmitted={false}
        specialDeliveryEvaluated={false}
        canReviewOrder={false}
      />
    )

    const addressStep = screen.getByText('Delivery Address').closest('li')
    expect(addressStep).toHaveClass('checkout-progress-step--current')
    expect(screen.getByText('Current')).toBeInTheDocument()
  })

  it('marks Delivery Address as completed when submitted', () => {
    render(
      <CheckoutProgress
        hasSpecialDelivery={false}
        deliverySubmitted={true}
        specialDeliveryEvaluated={false}
        canReviewOrder={false}
      />
    )

    const addressStep = screen.getByText('Delivery Address').closest('li')
    expect(addressStep).toHaveClass('checkout-progress-step--completed')
    expect(screen.getByText('Completed')).toBeInTheDocument()
  })

  it('marks Special Delivery as current when delivery submitted but not evaluated', () => {
    render(
      <CheckoutProgress
        hasSpecialDelivery={true}
        deliverySubmitted={true}
        specialDeliveryEvaluated={false}
        canReviewOrder={false}
      />
    )

    const specialStep = screen.getByText('Special Delivery').closest('li')
    expect(specialStep).toHaveClass('checkout-progress-step--current')
    expect(screen.getByText('Current')).toBeInTheDocument()
  })

  it('marks Special Delivery as completed when evaluated and can review', () => {
    render(
      <CheckoutProgress
        hasSpecialDelivery={true}
        deliverySubmitted={true}
        specialDeliveryEvaluated={true}
        canReviewOrder={true}
      />
    )

    const specialStep = screen.getByText('Special Delivery').closest('li')
    expect(specialStep).toHaveClass('checkout-progress-step--completed')
  })

  it('marks Review Order as current when can submit order', () => {
    render(
      <CheckoutProgress
        hasSpecialDelivery={false}
        deliverySubmitted={true}
        specialDeliveryEvaluated={false}
        canReviewOrder={true}
      />
    )

    const reviewStep = screen.getByText('Review Order').closest('li')
    expect(reviewStep).toHaveClass('checkout-progress-step--current')
  })

  it('has accessible navigation landmark', () => {
    render(
      <CheckoutProgress
        hasSpecialDelivery={false}
        deliverySubmitted={false}
        specialDeliveryEvaluated={false}
        canReviewOrder={false}
      />
    )

    expect(screen.getByRole('navigation', { name: 'Checkout progress' })).toBeInTheDocument()
  })

  it('steps have correct order and structure', () => {
    render(
      <CheckoutProgress
        hasSpecialDelivery={true}
        deliverySubmitted={true}
        specialDeliveryEvaluated={true}
        canReviewOrder={true}
      />
    )

    const steps = screen.getAllByRole('listitem')
    expect(steps[0]).toHaveClass('checkout-progress-step--completed')
    expect(steps[1]).toHaveClass('checkout-progress-step--completed')
    expect(steps[2]).toHaveClass('checkout-progress-step--current')
  })
})