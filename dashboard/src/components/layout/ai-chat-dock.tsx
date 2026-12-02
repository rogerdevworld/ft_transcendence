'use client';

import { useState } from 'react';
import { MessageSquareText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { AiChatDemo } from '@/features/ai-chat/components/ai-chat-demo';

export function AiChatDock() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button
        type='button'
        aria-label='Abrir chat con IA'
        onClick={() => setOpen(true)}
        className='fixed right-6 bottom-6 z-50 h-12 gap-2 rounded-full px-4 shadow-lg'
      >
        <MessageSquareText className='size-5' />
        <span>Chat IA</span>
      </Button>
      <DialogContent className='!fixed !inset-auto !right-5 !bottom-20 !left-auto !top-auto !h-[min(620px,75dvh)] !w-[min(420px,calc(100vw-2.5rem))] !max-w-none !translate-x-0 !translate-y-0 !gap-0 !overflow-hidden !p-3'>
        <DialogHeader className='sr-only'>
          <DialogTitle>Asistente de IA</DialogTitle>
          <DialogDescription>Chat de ayuda de la plataforma.</DialogDescription>
        </DialogHeader>
        <div className='h-full min-h-0'>
          <AiChatDemo />
        </div>
      </DialogContent>
    </Dialog>
  );
}
