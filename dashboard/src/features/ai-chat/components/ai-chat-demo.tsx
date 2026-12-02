'use client';

import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LoadingButton } from '@/components/ui/loading-button';
import { Textarea } from '@/components/ui/textarea';
import { Icons } from '@/components/icons';
import { cn } from '@/lib/utils';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport
} from '@/components/ui/message-scroller';
import { Message, MessageAvatar, MessageContent } from '@/components/ui/message';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { askAiAssistant } from '../api/service';

type ChatMessage = { id: string; role: 'user' | 'assistant'; text: string };

export function AiChatDemo() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function askQuestion(questionText: string) {
    const trimmedQuestion = questionText.trim();
    if (!trimmedQuestion || isBusy) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: trimmedQuestion
    };
    setMessages((current) => [...current, userMessage]);
    setQuestion('');
    setError(null);
    setIsBusy(true);

    try {
      const result = await askAiAssistant({ question: trimmedQuestion, top_k: 3 });
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: result.sources?.length
            ? `${result.answer}\n\nFuentes: ${result.sources.map((source) => source.title).join(' · ')}`
            : result.answer
        }
      ]);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'No se pudo consultar la IA.');
    } finally {
      setIsBusy(false);
    }
  }

  function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void askQuestion(question);
  }

  return (
    <div className='relative flex flex-1'>
      <div className='bg-card absolute inset-0 mx-auto flex w-full max-w-2xl flex-col overflow-hidden rounded-xl border'>
        <div className='flex shrink-0 items-center gap-2 border-b px-4 py-3'>
          <div className='bg-primary/10 text-primary flex size-8 items-center justify-center rounded-lg'>
            <Icons.sparkles className='size-4' />
          </div>
          <div className='min-w-0'>
            <p className='text-sm font-medium'>Asistente de administración</p>
            <p className='text-muted-foreground text-xs'>Ayuda para las tareas del panel 42 BASE</p>
          </div>
          <Badge variant='outline' className='ml-auto'>
            {isBusy ? 'Pensando' : 'API de IA'}
          </Badge>
        </div>

        <MessageScrollerProvider defaultScrollPosition='end' scrollPreviousItemPeek={64}>
          <MessageScroller className='min-h-0 flex-1'>
            <MessageScrollerViewport>
              <MessageScrollerContent className='px-4 py-4'>
                {messages.length === 0 ? (
                  <div className='text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 text-center text-sm'>
                    <Icons.sparkles className='size-8' />
                    <p>Pregunta cómo gestionar y moderar contenido desde el panel.</p>
                    <div className='mt-3 flex flex-wrap justify-center gap-2'>
                      {['¿Cómo apruebo una solicitud de artista?', '¿Cómo modero un lanzamiento?', '¿Dónde reviso los tickets?'].map((prompt) => (
                        <Button key={prompt} type='button' size='sm' variant='outline' onClick={() => void askQuestion(prompt)} disabled={isBusy}>
                          {prompt}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((message) => {
                    const isUser = message.role === 'user';
                    return (
                      <MessageScrollerItem key={message.id} messageId={message.id} scrollAnchor={isUser}>
                        <Message align={isUser ? 'end' : 'start'}>
                          <MessageAvatar
                            className={cn(
                              'size-8 self-start',
                              isUser ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary'
                            )}
                          >
                            {isUser ? <Icons.user className='size-4' /> : <Icons.sparkles className='size-4' />}
                          </MessageAvatar>
                          <MessageContent>
                            <Bubble variant={isUser ? 'default' : 'muted'} align={isUser ? 'end' : 'start'}>
                              <BubbleContent className='whitespace-pre-wrap'>{message.text}</BubbleContent>
                            </Bubble>
                          </MessageContent>
                        </Message>
                      </MessageScrollerItem>
                    );
                  })
                )}
                {isBusy && (
                  <MessageScrollerItem messageId='pending'>
                    <Message align='start'>
                      <MessageAvatar className='bg-primary/10 text-primary size-8 self-start'>
                        <Icons.sparkles className='size-4' />
                      </MessageAvatar>
                      <MessageContent><p className='text-muted-foreground px-3 py-2 text-sm'>Consultando al asistente…</p></MessageContent>
                    </Message>
                  </MessageScrollerItem>
                )}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton />
          </MessageScroller>
        </MessageScrollerProvider>

        <form onSubmit={submitQuestion} className='flex shrink-0 flex-col gap-2 border-t px-4 py-3'>
          {error && <p role='alert' className='text-destructive text-xs'>{error}</p>}
          <div className='flex items-end gap-2'>
            <Textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              placeholder='Escribe tu pregunta…'
              aria-label='Tu pregunta para el asistente'
              rows={2}
              disabled={isBusy}
              className='min-h-10 resize-none'
            />
            <LoadingButton type='submit' loading={isBusy} loadingLabel='Enviando' disabled={!question.trim()}>
              <Icons.send className='size-4' />
              Enviar
            </LoadingButton>
          </div>
          <div className='flex justify-end'>
            <Button type='button' variant='ghost' size='sm' onClick={() => { setMessages([]); setError(null); }} disabled={isBusy || messages.length === 0}>
              Limpiar conversación
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
