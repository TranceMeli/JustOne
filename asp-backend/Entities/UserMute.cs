namespace JustOne.Entities;

// Muting only hides MuterId's own view of MutedId's content - unlike a block, MutedId
// is never told and can still comment or post normally.
public class UserMute
{
    public int Id { get; set; }

    public string MuterId { get; set; } = default!;

    public string MutedId { get; set; } = default!;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
