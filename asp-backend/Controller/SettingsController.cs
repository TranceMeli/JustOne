using JustOne.Data;
using JustOne.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace JustOne.Controllers;

// A user's own privacy defaults - who may comment on their posts, and whether their guestbook
// entries are shown to everyone. Enforced in CommentsController and GuestbookController.
[ApiController]
[Route("api/settings/privacy")]
[Authorize]
public class SettingsController(AppDbContext db) : ControllerBase
{
    private string UserId => User.FindFirstValue(JwtRegisteredClaimNames.Sub)!;

    [HttpGet]
    public async Task<IActionResult> GetPrivacySettings()
    {
        var user = await db.Users.FindAsync(UserId);
        if (user is null)
        {
            return Unauthorized();
        }

        return Ok(new PrivacySettingsResponse(user.AllowComments, user.GuestbookVisible));
    }

    [HttpPut]
    public async Task<IActionResult> UpdatePrivacySettings(UpdatePrivacySettingsRequest request)
    {
        var user = await db.Users.FindAsync(UserId);
        if (user is null)
        {
            return Unauthorized();
        }

        user.AllowComments = request.AllowComments;
        user.GuestbookVisible = request.GuestbookVisible;
        await db.SaveChangesAsync();

        return Ok(new PrivacySettingsResponse(user.AllowComments, user.GuestbookVisible));
    }
}
