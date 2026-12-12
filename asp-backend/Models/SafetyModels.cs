using System.ComponentModel.DataAnnotations;

namespace JustOne.Models;

// "comment" | "guestbookEntry" (as a string so the frontend never has to know the enum's
// numeric value); TargetId is that comment's or entry's Id.
public record CreateReportRequest(string TargetType, int TargetId, [StringLength(200)] string Reason);

public record BlockUserRequest(string UserId);

public record MuteUserRequest(string UserId);

// One row in "Blocked accounts" / "Muted accounts".
public record SafetyListEntryResponse(string UserId, string DisplayName, DateTime CreatedAt);
