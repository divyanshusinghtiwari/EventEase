import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext';
import { Navbar } from '../../src/components/Navbar';
import { ErrorAlert, LoadingSpinner } from '../../src/components/StatusFeedback';
import {
  makeUser,
  seedAuthenticatedSession,
} from '../helpers/mockApi';

describe('Shared UI & Accessibility', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('renders accessible LoadingSpinner and ErrorAlert components', () => {
    render(
      <>
        <LoadingSpinner label="Loading upcoming events" />
        <ErrorAlert message="Something went wrong" />
      </>,
    );

    expect(screen.getByRole('status')).toHaveTextContent(/Loading upcoming events/i);
    expect(screen.getByRole('alert')).toHaveTextContent(/Something went wrong/i);
  });

  it('renders responsive navigation with accessible landmarks, role links, and keyboard focus', async () => {
    seedAuthenticatedSession(makeUser({ role: 'admin', name: 'Admin User' }));

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AuthProvider>
          <Navbar />
        </AuthProvider>
      </MemoryRouter>,
    );

    const nav = screen.getByRole('navigation');
    expect(nav).toBeInTheDocument();

    const menuToggle = screen.getByRole('button', { name: /toggle navigation menu/i });
    expect(menuToggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(menuToggle);
    expect(menuToggle).toHaveAttribute('aria-expanded', 'true');

    expect(screen.getByRole('link', { name: /events/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /my bookings/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /admin/i })).toBeInTheDocument();

    await user.tab();
    expect(document.activeElement).not.toBe(document.body);
  });
});
