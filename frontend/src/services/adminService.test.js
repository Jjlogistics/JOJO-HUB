import { beforeEach, describe, expect, it, vi } from 'vitest'

const { get } = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock('./apiClient', () => ({
  apiClient: { get },
}))

import { listActivityLogs } from './adminService'

describe('admin activity log endpoint', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('uses the backend-mounted activity endpoint', async () => {
    get.mockResolvedValue({ data: [], pagination: {} })

    await listActivityLogs({ page: 2, limit: 25, action: 'updated' })

    expect(get).toHaveBeenCalledWith('/api/admin/activity?page=2&limit=25&action=updated')
  })
})
