import { Component, type ReactNode } from 'react';

/**
 * Shows `fallback` where what it wraps could not be loaded or drawn, in place of a blank
 * page. Nothing is logged (main.tsx): an error could quote the chat.
 */
export class Safe extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
