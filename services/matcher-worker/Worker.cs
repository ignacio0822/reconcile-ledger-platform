using Npgsql;

namespace matcher_worker;

public class Worker : BackgroundService
{
    private readonly ILogger<Worker> _logger;
    private readonly string _connectionString;

    public Worker(ILogger<Worker> logger)
    {
        _logger = logger;
        _connectionString =
            Environment.GetEnvironmentVariable("DATABASE_URL_ADO")
            ?? "Host=127.0.0.1;Port=5433;Database=reconcile_ledger;Username=reconcile_user;Password=reconcile_password";
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("matcher-worker started against PostgreSQL 18 (port 5433).");

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                var processed = await ReconcilePendingEntriesAsync(stoppingToken);
                if (processed > 0)
                {
                    _logger.LogInformation("Reconciled {Count} ledger entries.", processed);
                }
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                _logger.LogError(ex, "Error during reconciliation cycle.");
            }

            await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken);
        }
    }

    private async Task<int> ReconcilePendingEntriesAsync(CancellationToken ct)
    {
        await using var conn = new NpgsqlConnection(_connectionString);
        await conn.OpenAsync(ct);

        const string selectSql = """
            SELECT le.id, le.batch_id, le.amount, le.currency
            FROM ledger_entries le
            LEFT JOIN reconciliation_matches rm ON rm.ledger_entry_id = le.id
            WHERE rm.id IS NULL
            ORDER BY le.created_at ASC
            LIMIT 50;
            """;

        var pending = new List<(Guid Id, Guid BatchId, decimal Amount, string Currency)>();

        await using (var selectCmd = new NpgsqlCommand(selectSql, conn))
        await using (var reader = await selectCmd.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct))
            {
                pending.Add((
                    reader.GetGuid(0),
                    reader.GetGuid(1),
                    reader.GetDecimal(2),
                    reader.GetString(3)
                ));
            }
        }

        if (pending.Count == 0)
        {
            return 0;
        }

        const string insertSql = """
            INSERT INTO reconciliation_matches (batch_id, ledger_entry_id, match_status, discrepancy_amount, resolution_notes)
            VALUES (@batchId, @entryId, @status, @discrepancy, @notes);
            """;

        foreach (var item in pending)
        {
            var isMatched = item.Amount > 0 && string.Equals(item.Currency, "CLP", StringComparison.OrdinalIgnoreCase);
            var status = isMatched ? "MATCHED" : "DISCREPANCY";
            var discrepancy = isMatched ? 0.00m : Math.Abs(item.Amount);
            var notes = isMatched
                ? "Auto-matched by matcher-worker v1 (positive CLP entry)."
                : "Flagged for review by matcher-worker v1 (non-positive amount or non-CLP currency).";

            await using var insertCmd = new NpgsqlCommand(insertSql, conn);
            insertCmd.Parameters.AddWithValue("batchId", item.BatchId);
            insertCmd.Parameters.AddWithValue("entryId", item.Id);
            insertCmd.Parameters.AddWithValue("status", status);
            insertCmd.Parameters.AddWithValue("discrepancy", discrepancy);
            insertCmd.Parameters.AddWithValue("notes", notes);
            await insertCmd.ExecuteNonQueryAsync(ct);
        }

        return pending.Count;
    }
}
