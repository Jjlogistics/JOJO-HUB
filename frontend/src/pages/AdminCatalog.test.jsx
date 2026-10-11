import { render, screen, waitFor } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../context/authContext'
import { listCatalogRecords } from '../services/catalogAdminService'
import AdminCatalog from './AdminCatalog'

vi.mock('../services/catalogAdminService', () => ({ listCatalogRecords: vi.fn() }))

function renderAdmin(value) {
  return render(<HelmetProvider><AuthContext.Provider value={value}><AdminCatalog /></AuthContext.Provider></HelmetProvider>)
}

describe('catalog administration access', () => {
  beforeEach(() => vi.clearAllMocks())

  it('denies ordinary authenticated users without fetching product records', () => {
    renderAdmin({ isAuthenticated: true, loading: false, catalogAdmin: false, claimsLoading: false })
    expect(screen.getByRole('heading', { name: /administrator access required/i })).toBeInTheDocument()
    expect(listCatalogRecords).not.toHaveBeenCalled()
  })

  it('loads records for a token with the catalog admin claim', async () => {
    listCatalogRecords.mockResolvedValue([])
    renderAdmin({ isAuthenticated: true, loading: false, catalogAdmin: true, claimsLoading: false })
    expect(await screen.findByRole('heading', { name: /no catalog records/i })).toBeInTheDocument()
    expect(screen.getByText(/firestore rules deny direct product writes/i)).toBeInTheDocument()
  })

  it('shows an honest permission error instead of treating access failure as an empty catalog', async () => {
    listCatalogRecords.mockRejectedValue({ code: 'permission-denied' })
    renderAdmin({ isAuthenticated: true, loading: false, catalogAdmin: true, claimsLoading: false })
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/catalog service denied this request/i))
  })
})
