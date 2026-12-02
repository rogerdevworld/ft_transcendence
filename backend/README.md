# Datos de demostración

Para poblar usuarios, artistas, contenido (música, podcasts, vídeos y audiolibros), salas, actividad histórica y tickets:

```sh
DEMO_SEED_PASSWORD='elige-una-frase-de-al-menos-12-caracteres' cargo run -- --seed-demo-data
```

Ejecuta el comando desde `backend/`. Aplica primero las migraciones pendientes y asigna la contraseña indicada a las cuentas demo; `demo.admin@example.com` es la cuenta administradora. Puede repetirse: actualiza los registros demo y reemplaza su actividad y tickets, sin borrar datos ajenos a la semilla.