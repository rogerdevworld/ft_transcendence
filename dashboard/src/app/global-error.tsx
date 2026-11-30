'use client';

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang='es'>
      <body>
        <div style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
          <h2>Algo salió mal</h2>
          <p>{error.message || 'Ha ocurrido un error inesperado.'}</p>
          <button type='button' onClick={() => reset()}>
            Reintentar
          </button>
        </div>
      </body>
    </html>
  );
}