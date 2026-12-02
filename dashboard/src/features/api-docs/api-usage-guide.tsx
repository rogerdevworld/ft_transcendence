'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, Search } from 'lucide-react';
import { API_ENDPOINTS, type HttpMethod } from '@/features/api-docs/api-docs.data';
import { API_USAGE_EXAMPLES, type ApiUsageExample } from '@/features/api-docs/api-usage.data';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const methodStyles: Record<HttpMethod, string> = {
  GET: 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400',
  POST: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  PUT: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  PATCH: 'border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-400',
  DELETE: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400',
};

function normalizedPath(path: string) {
  return path.split('?')[0].replace(/\{[^}]+\}/g, '{}').replace(/\/$/, '');
}

function referencedEndpoint(example: ApiUsageExample) {
  return API_ENDPOINTS.find(
    (endpoint) => endpoint.method === example.method && normalizedPath(endpoint.path) === normalizedPath(example.path),
  );
}

function requestCode(example: ApiUsageExample) {
  const helper = example.interface === 'Frontend' ? 'authenticatedFetch' : 'apiFetch';
  const variables = variablesFor(example);
  const variableDeclarations = variables.map((variable) => `const ${variable} = 42;`).join('\n');
  const pathCode = variables.reduce(
    (path, variable) => `${path}.replace('{${variable}}', encodeURIComponent(String(${variable})))`,
    `const path = '${example.path}';`,
  );
  let payload: string | null = null;
  if (example.request) {
    try {
      if (example.request.startsWith('multipart:')) {
        const fields = example.request.slice('multipart:'.length).split(',').map((field) => field.trim()).filter(Boolean);
        payload = `const payload = new FormData();\n${fields.map((field) => {
          const separator = field.indexOf('=');
          const key = separator < 0 ? field : field.slice(0, separator).trim();
          const value = separator < 0 ? '' : field.slice(separator + 1).trim();
          return `payload.append('${key}', '${value}');`;
        }).join('\n')}`;
      } else {
      payload = `const payload = ${JSON.stringify(JSON.parse(example.request), null, 2)};`;
      }
    } catch {
      payload = `// Prepara FormData si esta operación sube un archivo.\nconst payload = new FormData();`;
    }
  }
  const options = example.method === 'GET'
    ? ''
    : `, { method: '${example.method}'${payload ? `, body: ${payload.includes('FormData') ? 'payload' : 'JSON.stringify(payload)'}` : ''} }`;
  return `// ${example.feature}\n${variableDeclarations ? `${variableDeclarations}\n` : ''}${pathCode}\n${payload ? `${payload}\n` : ''}const response = await ${helper}(path${options});\nconst result = response.status === 204 ? undefined : await response.json();\nconsole.log(result);`;
}

function variablesFor(example: ApiUsageExample) {
  const pathVariables = Array.from(example.path.matchAll(/\{([^}]+)\}/g), (match) => match[1]);
  const queryVariables = Array.from(example.path.matchAll(/[?&]([^=]+)=\{([^}]+)\}/g), (match) => match[2]);
  return Array.from(new Set([...pathVariables, ...queryVariables]));
}

function UsageCard({ example }: { example: ApiUsageExample }) {
  const [copied, setCopied] = useState(false);
  const endpoint = referencedEndpoint(example);
  const variables = variablesFor(example);
  const code = requestCode(example);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch (error) {
      console.error('No se pudo copiar el ejemplo:', error);
    }
  }

  return (
    <Card className='min-w-0 overflow-hidden rounded-xl border shadow-sm'>
      <CardHeader className='space-y-3 border-b pb-4'>
        <div className='flex flex-wrap items-center gap-2'>
          <Badge variant='outline' className={methodStyles[example.method]}>{example.method}</Badge>
          <Badge variant='secondary'>{example.interface}</Badge>
          <span className='text-muted-foreground text-xs'>{example.feature}</span>
        </div>
        <CardTitle className='text-base'>{example.path}</CardTitle>
        <CardDescription>{example.purpose}</CardDescription>
      </CardHeader>
      <CardContent className='space-y-4 pt-4'>
        <div className='grid gap-3 sm:grid-cols-2'>
          <div className='rounded-lg border p-3'>
            <p className='mb-1 text-xs font-semibold uppercase tracking-wide'>Contexto</p>
            <p className='text-muted-foreground text-sm'>{example.feature} desde {example.interface === 'Frontend' ? 'la aplicación de usuarios' : 'el panel administrativo'}.</p>
          </div>
          <div className='rounded-lg border p-3'>
            <p className='mb-1 text-xs font-semibold uppercase tracking-wide'>Autenticación</p>
            <p className='text-muted-foreground text-sm'>La función HTTP adjunta el token de sesión cuando el endpoint necesita iniciar sesión. No copies tokens al código cliente.</p>
          </div>
        </div>

        {variables.length > 0 && (
          <div className='rounded-lg border p-3'>
            <p className='mb-2 text-xs font-semibold uppercase tracking-wide'>Variables de ruta</p>
            <dl className='grid gap-2 sm:grid-cols-2'>
              {variables.map((variable) => (
                <div key={variable} className='min-w-0 rounded-md bg-muted/60 px-3 py-2'>
                  <dt className='font-mono text-xs'>{`{${variable}}`}</dt>
                  <dd className='text-muted-foreground mt-1 text-xs'>ID, slug o valor que el componente obtiene de la selección actual.</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {example.request && (
          <div className='rounded-lg border p-3'>
            <p className='mb-2 text-xs font-semibold uppercase tracking-wide'>Datos enviados</p>
            <pre className='bg-muted max-h-64 overflow-auto rounded-md p-3 text-xs'><code>{example.request}</code></pre>
          </div>
        )}

        <div className='overflow-hidden rounded-lg border'>
          <div className='flex items-center justify-between gap-3 border-b px-3 py-2'>
            <p className='text-xs font-semibold uppercase tracking-wide'>Código de la petición</p>
            <Button type='button' variant='outline' size='sm' onClick={() => void copyCode()}>
              {copied ? <Check className='size-3.5' /> : <Copy className='size-3.5' />}
              {copied ? 'Copiado' : 'Copiar'}
            </Button>
          </div>
          <pre className='bg-muted max-h-72 overflow-auto p-3 text-xs leading-relaxed'><code>{code}</code></pre>
        </div>

        <div className='rounded-lg border p-3'>
          <p className='mb-2 text-xs font-semibold uppercase tracking-wide'>Respuesta documentada</p>
          {endpoint ? (
            <pre className='bg-muted max-h-72 overflow-auto rounded-md p-3 text-xs leading-relaxed'><code>{JSON.stringify(endpoint.sampleResponse, null, 2)}</code></pre>
          ) : (
            <p className='text-muted-foreground text-sm'>Esta ruta aún no tiene una salida de ejemplo en la referencia de endpoints.</p>
          )}
          {endpoint?.description && <p className='text-muted-foreground mt-2 text-xs'>{endpoint.description}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export function ApiUsageGuide() {
  const [query, setQuery] = useState('');
  const [surface, setSurface] = useState<'all' | 'Frontend' | 'Dashboard'>('all');
  const [method, setMethod] = useState<'all' | HttpMethod>('all');
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return API_USAGE_EXAMPLES.filter((example) =>
      (surface === 'all' || example.interface === surface) &&
      (method === 'all' || example.method === method) &&
      (!needle || `${example.feature} ${example.path} ${example.purpose} ${example.interface}`.toLowerCase().includes(needle)),
    );
  }, [method, query, surface]);

  return (
    <section className='mt-8 space-y-5'>
      <div className='border-b pb-4'>
        <p className='text-muted-foreground font-mono text-[10px] uppercase tracking-[0.18em]'>Referencia para integrar y mantener</p>
        <h2 className='mt-1 text-2xl font-semibold'>Uso de la API desde las interfaces</h2>
        <p className='text-muted-foreground mt-2 max-w-3xl text-sm'>Cada ficha indica dónde se usa la llamada, sus variables, los datos enviados, el código cliente y la salida documentada. Usa la página API para buscar y probar directamente un endpoint.</p>
      </div>

      <div className='grid gap-3 sm:grid-cols-3'>
        <Card className='rounded-xl border'><CardContent className='pt-4'><p className='text-muted-foreground text-xs'>Llamadas documentadas</p><p className='mt-1 text-2xl font-semibold'>{API_USAGE_EXAMPLES.length}</p></CardContent></Card>
        <Card className='rounded-xl border'><CardContent className='pt-4'><p className='text-muted-foreground text-xs'>Resultados filtrados</p><p className='mt-1 text-2xl font-semibold'>{visible.length}</p></CardContent></Card>
        <Card className='rounded-xl border'><CardContent className='pt-4'><p className='text-muted-foreground text-xs'>Superficies</p><p className='mt-1 text-2xl font-semibold'>Frontend · Dashboard</p></CardContent></Card>
      </div>

      <div className='flex flex-col gap-3 rounded-xl border p-4'>
        <div className='relative w-full sm:max-w-lg'>
          <Search className='text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2' />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder='Buscar función, ruta o contexto' className='pl-9' aria-label='Buscar usos de API' />
        </div>
        <div className='flex flex-wrap gap-2'>
          {(['all', 'Frontend', 'Dashboard'] as const).map((value) => <Button key={value} type='button' size='sm' variant={surface === value ? 'default' : 'outline'} onClick={() => setSurface(value)}>{value === 'all' ? 'Todas las interfaces' : value}</Button>)}
        </div>
        <div className='flex flex-wrap gap-2'>
          {(['all', 'GET', 'POST', 'PATCH', 'DELETE'] as const).map((value) => <Button key={value} type='button' size='sm' variant={method === value ? 'default' : 'outline'} onClick={() => setMethod(value)}>{value === 'all' ? 'Todos los métodos' : value}</Button>)}
        </div>
      </div>

      {visible.length ? <div className='grid min-w-0 gap-4 xl:grid-cols-2'>{visible.map((example) => <UsageCard key={`${example.interface}-${example.feature}-${example.method}-${example.path}`} example={example} />)}</div> : <Card className='rounded-xl border'><CardContent className='text-muted-foreground py-10 text-center text-sm'>No hay llamadas que coincidan con esos filtros.</CardContent></Card>}
    </section>
  );
}
