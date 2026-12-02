'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { API_ENDPOINTS, AUTH_FLOW_DOC } from '@/features/api-docs/api-docs.data';
import type { ApiEndpoint, HttpMethod } from '@/features/api-docs/api-docs.data';
import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Icons } from '@/components/icons';
import { Textarea } from '@/components/ui/textarea';
import { apiFetch } from '@/lib/api-client';

const methodStyles: Record<HttpMethod, string> = {
  GET: 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400',
  POST: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  PUT: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  PATCH: 'border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-400',
  DELETE: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
};

function JsonBlock({
  title,
  value,
}: {
  title: string;
  value: Record<string, unknown> | unknown[];
}) {
  return (
    <div className='min-w-0'>
      <h3 className='text-muted-foreground mb-2 text-xs font-medium uppercase tracking-wide'>
        {title}
      </h3>
      <pre className='bg-muted max-h-96 overflow-auto rounded-lg p-3 text-xs leading-relaxed'>
        <code>{JSON.stringify(value, null, 2)}</code>
      </pre>
    </div>
  );
}

function EndpointCard({ endpoint }: { endpoint: ApiEndpoint }) {
  const [expanded, setExpanded] = useState(false);
  const [testerOpen, setTesterOpen] = useState(false);
  const pathParams = Array.from(endpoint.path.matchAll(/\{([^}]+)\}/g), (match) => match[1]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [requestBody, setRequestBody] = useState(
    JSON.stringify(endpoint.sampleBody ?? {}, null, 2)
  );
  const [responseBody, setResponseBody] = useState<Record<string, unknown> | unknown[] | null>(
    null
  );
  const [running, setRunning] = useState(false);

  async function copyPath() {
    try {
      await navigator.clipboard.writeText(endpoint.path);
      toast.success('Ruta copiada');
    } catch (error) {
      console.error('Unable to copy API path:', error);
      toast.error('No se pudo copiar la ruta');
    }
  }

  async function runEndpoint(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const missingParam = pathParams.find((param) => !values[param]?.trim());
    if (missingParam) {
      toast.error(`Completa el parámetro ${missingParam}`);
      return;
    }

    const path = endpoint.path.replace(/\{([^}]+)\}/g, (_, param: string) =>
      encodeURIComponent(values[param].trim())
    );
    let body: string | undefined;
    if (!['GET', 'DELETE'].includes(endpoint.method)) {
      try {
        JSON.parse(requestBody);
        body = requestBody;
      } catch {
        toast.error('El body debe ser JSON válido');
        return;
      }
    }

    setRunning(true);
    setResponseBody(null);
    try {
      const response = await apiFetch(path, { method: endpoint.method, body });
      const raw = await response.text();
      let payload: Record<string, unknown> | unknown[];
      if (!raw) {
        payload = { status: response.status, message: 'Solicitud completada sin contenido.' };
      } else {
        try {
          const parsed: unknown = JSON.parse(raw);
          payload =
            typeof parsed === 'object' && parsed !== null
              ? (parsed as Record<string, unknown> | unknown[])
              : { result: parsed };
        } catch {
          payload = { status: response.status, result: raw };
        }
      }
      setResponseBody(payload);
      if (!response.ok) {
        toast.error(`La API respondió ${response.status}`);
      } else {
        toast.success(`Solicitud completada (${response.status})`);
      }
    } catch (error) {
      console.error('API request failed:', error);
      toast.error(error instanceof Error ? error.message : 'No se pudo completar la solicitud');
    } finally {
      setRunning(false);
    }
  }

  return (
    <Card>
      <CardHeader className='gap-3'>
        <div className='flex flex-wrap items-center gap-2'>
          <Badge variant='outline' className={methodStyles[endpoint.method]}>
            {endpoint.method}
          </Badge>
          <code className='bg-muted rounded-md px-2 py-1 font-mono text-xs sm:text-sm'>
            {endpoint.path}
          </code>
          <Badge variant='secondary'>{endpoint.module}</Badge>
          <Badge variant={endpoint.authRequired ? 'outline' : 'secondary'}>
            {endpoint.authRequired ? 'Autenticación requerida' : 'Público'}
          </Badge>
        </div>
        <div className='flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'>
          <div className='min-w-0'>
            <CardTitle>{endpoint.summary}</CardTitle>
            <CardDescription className='mt-1'>{endpoint.description}</CardDescription>
          </div>
          <div className='flex shrink-0 gap-2'>
            <Button type='button' variant='outline' size='sm' onClick={copyPath}>
              <Icons.forms />
              Copiar ruta
            </Button>
            <Button
              type='button'
              variant='outline'
              size='sm'
              aria-expanded={expanded}
              onClick={() => setExpanded((open) => !open)}
            >
              {expanded ? 'Ocultar JSON' : 'Ver JSON'}
              <Icons.chevronDown
                className={`transition-transform ${expanded ? 'rotate-180' : ''}`}
              />
            </Button>
            {endpoint.testable !== false && (
              <Button
                type='button'
                variant='outline'
                size='sm'
                aria-expanded={testerOpen}
                onClick={() => setTesterOpen((open) => !open)}
              >
                {testerOpen ? 'Cerrar prueba' : 'Probar'}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      {(expanded || testerOpen) && (
        <CardContent className='grid gap-5 border-t pt-4 md:grid-cols-2'>
          {expanded && (
            <>
              {endpoint.sampleBody && <JsonBlock title='Request body' value={endpoint.sampleBody} />}
              <div className={endpoint.sampleBody ? '' : 'md:col-span-2'}>
                <JsonBlock title='Respuesta de ejemplo' value={endpoint.sampleResponse} />
              </div>
            </>
          )}
          {testerOpen && (
            <form onSubmit={runEndpoint} className='grid gap-3 border-t pt-4 md:col-span-2'>
              <h3 className='text-sm font-semibold'>Probar endpoint</h3>
              {pathParams.map((param) => (
                <label key={param} className='grid gap-1 text-sm'>
                  {param}
                  <Input
                    value={values[param] ?? ''}
                    onChange={(event) =>
                      setValues((current) => ({ ...current, [param]: event.target.value }))
                    }
                    placeholder={`Valor para ${param}`}
                  />
                </label>
              ))}
              {!['GET', 'DELETE'].includes(endpoint.method) && (
                <Textarea
                  value={requestBody}
                  onChange={(event) => setRequestBody(event.target.value)}
                  rows={8}
                  aria-label='Request body JSON'
                  className='font-mono text-xs'
                />
              )}
              <Button type='submit' disabled={running} className='w-fit'>
                {running ? 'Enviando…' : `${endpoint.method} ${endpoint.path}`}
              </Button>
              {responseBody && <JsonBlock title='Respuesta recibida' value={responseBody} />}
            </form>
          )}
        </CardContent>
      )}
    </Card>
  );
}

export default function ApiDocumentationPage() {
  const [query, setQuery] = useState('');
  const [selectedModule, setSelectedModule] = useState('all');
  const modules = useMemo(
    () => Array.from(new Set(API_ENDPOINTS.map((endpoint) => endpoint.module))),
    []
  );
  const visibleEndpoints = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return API_ENDPOINTS.filter((endpoint) => {
      const matchesModule = selectedModule === 'all' || endpoint.module === selectedModule;
      const matchesQuery =
        !normalizedQuery ||
        [endpoint.path, endpoint.summary, endpoint.description, endpoint.module]
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery);
      return matchesModule && matchesQuery;
    });
  }, [query, selectedModule]);

  return (
    <PageContainer
      pageTitle='API'
      pageDescription='Referencia y probador interactivo. Las solicitudes usan el servidor configurado y el token Bearer de tu sesión.'
    >
      <div className='flex min-w-0 flex-col gap-6'>
        <div className='grid gap-3 sm:grid-cols-3'>
          <Card className='gap-2 py-4'>
            <CardContent>
              <p className='text-muted-foreground text-sm'>Endpoints</p>
              <p className='mt-1 text-2xl font-semibold tabular-nums'>{API_ENDPOINTS.length}</p>
            </CardContent>
          </Card>
          <Card className='gap-2 py-4'>
            <CardContent>
              <p className='text-muted-foreground text-sm'>Módulos</p>
              <p className='mt-1 text-2xl font-semibold tabular-nums'>{modules.length}</p>
            </CardContent>
          </Card>
          <Card className='gap-2 py-4'>
            <CardContent>
              <p className='text-muted-foreground text-sm'>Resultados</p>
              <p className='mt-1 text-2xl font-semibold tabular-nums'>{visibleEndpoints.length}</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Autenticación 2FA</CardTitle>
            <CardDescription>
              Flujo actual de autenticación y uso de sesiones.
            </CardDescription>
          </CardHeader>
          <CardContent className='grid gap-3 md:grid-cols-3'>
            {AUTH_FLOW_DOC.steps.map((step) => (
              <div key={step.step} className='bg-muted/50 rounded-lg border p-4'>
                <Badge variant='outline'>Paso {step.step}</Badge>
                <p className='mt-3 font-mono text-xs'>{step.endpoint}</p>
                <p className='text-muted-foreground mt-2 text-sm'>{step.detail}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <section className='flex min-w-0 flex-col gap-3'>
          <div className='relative w-full sm:max-w-sm'>
            <Icons.search className='text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2' />
            <Input
              type='search'
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder='Buscar ruta, módulo o descripción'
              className='pl-9'
              aria-label='Buscar endpoints'
            />
          </div>
          <div className='flex flex-wrap gap-2'>
            <Button
              type='button'
              size='sm'
              variant={selectedModule === 'all' ? 'default' : 'outline'}
              onClick={() => setSelectedModule('all')}
            >
              Todos
            </Button>
            {modules.map((module) => (
              <Button
                key={module}
                type='button'
                size='sm'
                variant={selectedModule === module ? 'default' : 'outline'}
                onClick={() => setSelectedModule(module)}
              >
                {module}
              </Button>
            ))}
          </div>
          <div className='grid min-w-0 gap-3'>
            {visibleEndpoints.map((endpoint) => (
              <EndpointCard key={endpoint.id} endpoint={endpoint} />
            ))}
            {visibleEndpoints.length === 0 && (
              <Card>
                <CardContent className='text-muted-foreground py-10 text-center'>
                  No se encontraron endpoints.
                  <Button
                    type='button'
                    variant='link'
                    onClick={() => {
                      setQuery('');
                      setSelectedModule('all');
                    }}
                  >
                    Limpiar filtros
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        </section>
      </div>
    </PageContainer>
  );
}
