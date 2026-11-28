import React from 'react';
import {
  Bot,
  Code2,
  Database,
  Lightbulb,
  Map,
  PenLine,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

export const AgentIcon: React.FC<{ icon?: string; className?: string }> = ({
  icon = 'bot',
  className = 'w-4 h-4',
}) => {
  switch (icon) {
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'search':
      return <Search className={className} />;
    case 'code':
      return <Code2 className={className} />;
    case 'pen':
      return <PenLine className={className} />;
    case 'scale':
      return <Scale className={className} />;
    case 'map':
      return <Map className={className} />;
    case 'database':
      return <Database className={className} />;
    case 'lightbulb':
      return <Lightbulb className={className} />;
    case 'shield':
      return <ShieldCheck className={className} />;
    default:
      return <Bot className={className} />;
  }
};
