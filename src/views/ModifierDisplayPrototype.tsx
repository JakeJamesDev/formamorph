import { ScrollArea } from '@/components/ui/scroll-area';
import { ModifierDisplayReference } from '@/components/design-system/ModifierDisplayReference';

/** The Modifier display reference on a page of its own, one state per route. */
export default function ModifierDisplayPrototype() {
  return (
    <div className="fixed inset-0 bg-background text-foreground">
      <ScrollArea className="h-full">
        <main className="mx-auto max-w-5xl p-4 sm:p-8">
          <ModifierDisplayReference />
        </main>
      </ScrollArea>
    </div>
  );
}
