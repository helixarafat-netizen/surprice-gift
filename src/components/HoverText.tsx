import {ElementType} from 'react';

type HoverVariant = 'default' | 'display' | 'soft' | 'onAccent';

interface HoverTextProps {
  text: string;
  as?: ElementType;
  className?: string;
  variant?: HoverVariant;
  preserveNewlines?: boolean;
}

export function HoverText({
  text,
  as: Component = 'span',
  className = '',
  preserveNewlines = false,
}: HoverTextProps) {
  if (preserveNewlines) {
    return (
      <Component className={`whitespace-pre-wrap ${className}`.trim()}>
        {text}
      </Component>
    );
  }

  return <Component className={className}>{text}</Component>;
}
