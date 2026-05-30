import type { ButtonHTMLAttributes, PropsWithChildren } from 'react';

type ButtonProps = PropsWithChildren<ButtonHTMLAttributes<HTMLButtonElement>>;

export function Button({ children, ...props }: ButtonProps) {
  return (
    <button
      {...props}
      style={{
        background: '#1f6feb',
        border: 0,
        borderRadius: 6,
        color: '#ffffff',
        cursor: 'pointer',
        font: 'inherit',
        fontWeight: 700,
        padding: '12px 18px',
      }}
    >
      {children}
    </button>
  );
}
