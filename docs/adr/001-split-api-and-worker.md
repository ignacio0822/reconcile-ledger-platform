# ADR-001: Separación entre API transaccional (NestJS) y motor de conciliación (.NET)

- **Contexto:** El cruce de lotes financieros implica lectura de archivos, normalización y reglas de coincidencia con tolerancias.
- **Decisión:** Mantener NestJS + PostgreSQL para autenticación, RBAC, idempotencia y auditoría; delegar el procesamiento por lotes a un worker en C# (.NET).
- **Consecuencia:** Mayor claridad de responsabilidades y pruebas independientes por lenguaje, a costa de definir contratos HTTP/JSON explícitos entre servicios.
