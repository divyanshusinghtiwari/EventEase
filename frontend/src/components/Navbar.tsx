import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { isAuthenticated, isAdmin, user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-indigo-50 text-indigo-700'
        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <header className="border-b border-slate-200 bg-white shadow-xs">
      <nav
        aria-label="Main navigation"
        className="mx-auto max-w-6xl px-4 sm:px-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 py-3">
          <Link
            to="/"
            onClick={() => setMenuOpen(false)}
            className="flex flex-col leading-tight focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded-md px-1"
          >
            <span
              role="heading"
              aria-level={1}
              className="text-xl font-bold tracking-tight text-indigo-700"
            >
              EventEase
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              Event Ticket Booking System
            </span>
          </Link>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 p-2 text-slate-700 hover:bg-slate-100 md:hidden focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <span className="sr-only">Menu</span>
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.8}
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
              />
            </svg>
          </button>

          <div
            className={`${
              menuOpen ? 'flex' : 'hidden'
            } w-full flex-col gap-3 border-t border-slate-200 pt-3 md:flex md:w-auto md:flex-1 md:flex-row md:items-center md:justify-between md:border-t-0 md:pt-0`}
          >
            <div className="flex flex-col gap-1 md:flex-row md:items-center md:gap-2">
              <NavLink
                to="/"
                end
                className={linkClass}
                onClick={() => setMenuOpen(false)}
              >
                Events
              </NavLink>
              {isAuthenticated && (
                <NavLink
                  to="/bookings"
                  className={linkClass}
                  onClick={() => setMenuOpen(false)}
                >
                  My Bookings
                </NavLink>
              )}
              {isAdmin && (
                <NavLink
                  to="/admin"
                  className={linkClass}
                  onClick={() => setMenuOpen(false)}
                >
                  Admin
                </NavLink>
              )}
            </div>

            <div className="flex flex-col gap-2 border-t border-slate-100 pt-2 md:flex-row md:items-center md:gap-3 md:border-t-0 md:pt-0">
              {isAuthenticated && user ? (
                <>
                  <span className="px-3 text-sm font-medium text-slate-700 md:px-0">
                    {user.name}
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 md:text-center"
                  >
                    Log out
                  </button>
                </>
              ) : (
                <>
                  <NavLink
                    to="/login"
                    className={linkClass}
                    onClick={() => setMenuOpen(false)}
                  >
                    Log in
                  </NavLink>
                  <Link
                    to="/register"
                    onClick={() => setMenuOpen(false)}
                    className="rounded-lg bg-indigo-600 px-3.5 py-2 text-center text-sm font-semibold text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    Register
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}
