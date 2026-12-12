namespace JustOne.Entities;

public enum ReportTargetType
{
    Comment,
    GuestbookEntry
}

// Who reported what, and why. No moderation queue reads this yet - it exists so a report
// is never silently dropped, and can be queried directly until one is built.
public class Report
{
    public int Id { get; set; }

    public string ReporterId { get; set; } = default!;

    public ReportTargetType TargetType { get; set; }

    public int TargetId { get; set; }

    public string Reason { get; set; } = default!;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
