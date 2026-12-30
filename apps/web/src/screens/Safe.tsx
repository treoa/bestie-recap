import { Component, type ReactNode } from 'react';

/**
 * Shows `fallback` if its children fail to load or render, instead of a blank page. Nothing is
 * logged (see main.tsx), since errors could quote the chat.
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
