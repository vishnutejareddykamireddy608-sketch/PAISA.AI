import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

const PADDING_CLASSES = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export function Card({
  padding = 'md',
  interactive = false,
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`glass-panel rounded-2xl ${PADDING_CLASSES[padding]} ${
        interactive
          ? 'transition-colors duration-150 hover:border-[#9ec3a9] hover:bg-white'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
