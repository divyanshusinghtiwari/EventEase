import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import { AppRoutes } from '../../src/App';
import {
  jsonResponse,
  makeUser,
  mockFetchImplementation,
} from '../helpers/mockApi';

describe('Authentication UI & Session Flow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  function renderAt(initialRoute: string) {
    return render(
      <MemoryRouter initialEntries={[initialRoute]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>,
    );
  }

  it('renders registration form fields and validates invalid inputs before submitting', async () => {
    const fetchSpy = mockFetchImplementation(() =>
      jsonResponse({ events: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } }),
    );
    const user = userEvent.setup();

    renderAt('/register');

    const nameInput = screen.getByLabelText(/name/i);
    const emailInput = screen.getByLabelText(/email/i);
    const passwordInput = screen.getByLabelText(/password/i);
    const submitBtn = screen.getByRole('button', { name: /create account|register/i });

    expect(nameInput).toBeInTheDocument();
    expect(emailInput).toBeInTheDocument();
    expect(passwordInput).toBeInTheDocument();

    // Submit empty form
    await user.click(submitBtn);
    expect(screen.getByRole('alert')).toBeInTheDocument();

    // Invalid email & weak password
    await user.type(nameInput, 'Alice Buyer');
    await user.type(emailInput, 'bad-email');
    await user.type(passwordInput, 'weak');
    await user.click(submitBtn);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalledWith(
      expect.stringContaining('/api/auth/register'),
      expect.anything(),
    );
  });

  it('registers a new user, stores session state, and allows logout', async () => {
    const newUser = makeUser({ name: 'Alice Buyer', email: 'alice@example.com' });
    const fetchSpy = mockFetchImplementation((url) => {
      if (url.endsWith('/api/auth/register')) {
        return jsonResponse({ token: 'reg-jwt-123', user: newUser }, 201);
      }
      return jsonResponse({
        events: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      });
    });

    const user = userEvent.setup();
    renderAt('/register');

    await user.type(screen.getByLabelText(/name/i), 'Alice Buyer');
    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Password1');
    await user.click(screen.getByRole('button', { name: /create account|register/i }));

    await waitFor(() => {
      expect(screen.getByText(/Alice Buyer/i)).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/auth/register'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          name: 'Alice Buyer',
          email: 'alice@example.com',
          password: 'Password1',
        }),
      }),
    );

    const logoutBtn = screen.getByRole('button', { name: /log ?out/i });
    await user.click(logoutBtn);

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /log ?out/i })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: /log ?in/i })).toBeInTheDocument();
    });
  });

  it('renders login form, logs in valid user, and persists session across remount', async () => {
    const loggedInUser = makeUser({ name: 'Alice Buyer', email: 'alice@example.com' });
    mockFetchImplementation((url) => {
      if (url.endsWith('/api/auth/login')) {
        return jsonResponse({ token: 'login-jwt-456', user: loggedInUser }, 200);
      }
      return jsonResponse({
        events: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      });
    });

    const user = userEvent.setup();
    const { unmount } = renderAt('/login');

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Password1');
    await user.click(screen.getByRole('button', { name: /log ?in|sign in/i }));

    await waitFor(() => {
      expect(screen.getByText(/Alice Buyer/i)).toBeInTheDocument();
    });
    await screen.findByText(/No upcoming events match your criteria/i);

    unmount();
    renderAt('/');
    await screen.findByText(/No upcoming events match your criteria/i);
    expect(screen.getByText(/Alice Buyer/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /log ?out/i })).toBeInTheDocument();
  });

  it('displays server error message when login fails', async () => {
    mockFetchImplementation((url) => {
      if (url.endsWith('/api/auth/login')) {
        return jsonResponse(
          { error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' } },
          401,
        );
      }
      return jsonResponse({});
    });

    const user = userEvent.setup();
    renderAt('/login');

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'WrongPass1');
    await user.click(screen.getByRole('button', { name: /log ?in|sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Invalid email or password/i);
    });
  });
});
