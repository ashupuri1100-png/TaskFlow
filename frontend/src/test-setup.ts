import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(cleanup);
Object.defineProperty(window, 'matchMedia', { configurable: true, value: (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {} }) });
Object.defineProperty(window, 'scrollTo', { value: vi.fn(), configurable: true });
class TestResizeObserver { observe() {} unobserve() {} disconnect() {} }
Object.defineProperty(window, 'ResizeObserver', { value: TestResizeObserver, configurable: true });
