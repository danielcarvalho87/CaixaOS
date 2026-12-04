import { Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

interface ComingSoonPageProps {
  title: string;
  phase: string;
  description: string;
}

export function ComingSoonPage({
  title,
  phase,
  description,
}: ComingSoonPageProps) {
  return (
    <Card className="mx-auto max-w-2xl">
      <CardContent className="flex flex-col items-center gap-4 p-10 text-center">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl brand-gradient text-white shadow-md">
          <Sparkles className="h-6 w-6" />
        </div>
        <Badge variant="forecast">{phase}</Badge>
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        <p className="max-w-md text-sm text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
}
