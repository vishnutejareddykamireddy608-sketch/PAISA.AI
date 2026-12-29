import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'icon';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#1f6b3a] hover:bg-[#123d22] active:bg-[#0f3a20] text-white font-semibold shadow-sm shadow-[#0f3a20]/20',
  secondary:
    'bg-white hover:bg-[#eaf4ec] text-[#0f3a20] border border-[#bfd7c6] font-medium',
  ghost:
    'bg-transparent hover:bg-[#d3ead8]/70 text-[#285738] hover:text-[#0f3a20] font-medium',
  danger:
    'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-medium',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'px-4 py-2 text-sm rounded-xl gap-2',
  icon: 'p-2 rounded-xl',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#1f6b3a] focus-visible:outline-offset-2 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    />
  );
}
