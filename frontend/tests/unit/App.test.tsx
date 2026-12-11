import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../../src/App';

describe('App smoke test', () => {
  it('renders the EventEase application shell', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { name: /EventEase/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Event Ticket Booking System/i),
    ).toBeInTheDocument();
  });
});
