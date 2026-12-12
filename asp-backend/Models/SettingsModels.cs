namespace JustOne.Models;

public record PrivacySettingsResponse(bool AllowComments, bool GuestbookVisible);

public record UpdatePrivacySettingsRequest(bool AllowComments, bool GuestbookVisible);
