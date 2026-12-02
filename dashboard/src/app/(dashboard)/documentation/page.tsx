import PageContainer from '@/components/layout/page-container';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiUsageGuide } from '@/features/api-docs/api-usage-guide';

const creatorTypes = [
  'Cantante',
  'Músico',
  'Comediante',
  'Actor/actriz',
  'Cineasta',
  'Bailarín',
  'Podcaster',
  'Creador',
  'Otro'
];

export const metadata = { title: 'Dashboard: Guía de uso' };

export default function UserGuidePage() {
  return (
    <PageContainer
      pageTitle='Guía de uso'
      pageDescription='Guía rápida de roles, publicación de contenido y herramientas de administración.'
    >
      <div className='grid gap-4 lg:grid-cols-2'>
        <Card>
          <CardHeader>
            <CardTitle>Usuarios y artistas</CardTitle>
            <CardDescription>El acceso de creador requiere aprobación del equipo administrador.</CardDescription>
          </CardHeader>
          <CardContent className='space-y-3 text-sm'>
            <p>Las cuentas nuevas comienzan como oyentes. Desde el perfil, una persona puede elegir su categoría y enviar una solicitud para convertirse en artista.</p>
            <div className='flex flex-wrap gap-2'>
              {creatorTypes.map((type) => <Badge key={type} variant='secondary'>{type}</Badge>)}
            </div>
            <p>Una vez aprobada la solicitud, el artista puede completar su perfil público, añadir biografía y banner, y preparar contenido para la plataforma.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Publicar contenido</CardTitle>
            <CardDescription>Todo contenido nuevo pasa por moderación.</CardDescription>
          </CardHeader>
          <CardContent className='space-y-3 text-sm'>
            <p>Los creadores aprobados pueden enviar música, podcasts, vídeos y otros formatos habilitados. El contenido permanece pendiente y no se publica hasta que un administrador lo aprueba.</p>
            <p>Las ediciones que requieren revisión vuelven a la cola de moderación. El estado y las notas disponibles se consultan desde el perfil de creador o las secciones de contenido del panel.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Calendario y eventos</CardTitle>
            <CardDescription>Conciertos y actividades aparecen en el calendario público después de su aprobación.</CardDescription>
          </CardHeader>
          <CardContent className='space-y-3 text-sm'>
            <p>Los artistas aprobados pueden añadir eventos desde su perfil. Cada evento nuevo queda pendiente de revisión; el calendario administrativo reúne eventos pendientes, aprobados y rechazados.</p>
            <p>El público y los perfiles de artista solo muestran eventos aprobados.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notificaciones, soporte y ajustes</CardTitle>
            <CardDescription>Revisa actividad y preferencias desde el menú de cuenta.</CardDescription>
          </CardHeader>
          <CardContent className='space-y-3 text-sm'>
            <p>El indicador de color del avatar señala notificaciones pendientes, como mensajes o decisiones de moderación. Abre el menú de cuenta para consultar y marcar avisos como leídos.</p>
            <p>El chat y las notificaciones están disponibles desde el menú de cuenta. El asistente del dashboard se abre desde el botón flotante.</p>
            <p>El modo claro u oscuro se cambia en la página de ajustes de cuenta. Para problemas de acceso o contenido, usa la sección de soporte.</p>
          </CardContent>
        </Card>
      </div>
      <ApiUsageGuide />
    </PageContainer>
  );
}
