import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { User } from 'oidc-client-ts';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import * as AuthContextModule from '@/auth/AuthContext';

describe('ProtectedRoute component', () => {
  const mockLogin = vi.fn();
  const mockLogout = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders loading state when auth state is loading', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      profile: null,
      roles: [],
      accountType: null,
      loading: true,
      isAuthenticated: false,
      sessionLoopError: null,
      clearSessionLoopError: vi.fn(),
      login: mockLogin,
      logout: mockLogout,
      setUserFromCallback: vi.fn(),
    });

    render(
      <MemoryRouter>
        <ProtectedRoute requiredRole="CUSTOMER">
          <div>Protected Content</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByText(/Verifying SecurePay session/i)).toBeInTheDocument();
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
  });

  it('initiates login redirect when unauthenticated', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: null,
      profile: null,
      roles: [],
      accountType: null,
      loading: false,
      isAuthenticated: false,
      sessionLoopError: null,
      clearSessionLoopError: vi.fn(),
      login: mockLogin,
      logout: mockLogout,
      setUserFromCallback: vi.fn(),
    });

    render(
      <MemoryRouter>
        <ProtectedRoute requiredRole="CUSTOMER">
          <div>Protected Content</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(mockLogin).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
  });

  it('renders clean 403 Forbidden page when user lacks required role', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { access_token: 'valid_token' } as unknown as User,
      profile: {
        sub: 'user-123',
        email: 'customer@example.com',
        fullName: 'Customer User',
        accountType: 'CUSTOMER',
        roles: ['CUSTOMER'],
        onboardingCompleted: true,
      },
      roles: ['CUSTOMER'],
      accountType: 'CUSTOMER',
      loading: false,
      isAuthenticated: true,
      sessionLoopError: null,
      clearSessionLoopError: vi.fn(),
      login: mockLogin,
      logout: mockLogout,
      setUserFromCallback: vi.fn(),
    });

    render(
      <MemoryRouter>
        <ProtectedRoute requiredRole="ADMIN">
          <div>Admin Only Secret Panel</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByText('403 - Access Denied')).toBeInTheDocument();
    expect(screen.getByText(/Required access level:/i)).toBeInTheDocument();
    expect(screen.queryByText('Admin Only Secret Panel')).not.toBeInTheDocument();
  });

  it('renders protected children when role matches', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { access_token: 'valid_token' } as unknown as User,
      profile: {
        sub: 'merchant-123',
        email: 'merchant@example.com',
        fullName: 'Merchant Business',
        accountType: 'MERCHANT',
        roles: ['MERCHANT'],
        onboardingCompleted: true,
      },
      roles: ['MERCHANT'],
      accountType: 'MERCHANT',
      loading: false,
      isAuthenticated: true,
      sessionLoopError: null,
      clearSessionLoopError: vi.fn(),
      login: mockLogin,
      logout: mockLogout,
      setUserFromCallback: vi.fn(),
    });

    render(
      <MemoryRouter>
        <ProtectedRoute requiredRole="MERCHANT">
          <div>Merchant Protected Content</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByText('Merchant Protected Content')).toBeInTheDocument();
    expect(screen.queryByText('403 - Access Denied')).not.toBeInTheDocument();
  });
});
