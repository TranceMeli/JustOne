namespace JustOne.Entities;

// Blocking is directional: BlockerId no longer wants to see or hear from BlockedId.
// A blocked user can no longer comment on the blocker's posts (PostsController owner check).
public class UserBlock
{
    public int Id { get; set; }

    public string BlockerId { get; set; } = default!;

    public string BlockedId { get; set; } = default!;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
