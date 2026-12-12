using JustOne.Data;
using JustOne.Entities;
using JustOne.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace JustOne.Controllers;

// Reporting, blocking and muting - the safety tools every social app needs from day one
// (reachable in two taps from a comment or guestbook entry; a report confirms receipt to
// the reporter; nobody is ever told who reported, blocked or muted them).
[ApiController]
[Route("api")]
[Authorize]
public class SafetyController(AppDbContext db) : ControllerBase
{
    private string UserId => User.FindFirstValue(JwtRegisteredClaimNames.Sub)!;

    // POST /api/reports { targetType: "comment" | "guestbookEntry", targetId, reason }
    [HttpPost("reports")]
    public async Task<IActionResult> CreateReport(CreateReportRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Reason))
        {
            return BadRequest("Please choose a reason.");
        }

        ReportTargetType targetType;
        bool exists;
        switch (request.TargetType)
        {
            case "comment":
                targetType = ReportTargetType.Comment;
                exists = await db.Comments.AnyAsync(c => c.Id == request.TargetId);
                break;
            case "guestbookEntry":
                targetType = ReportTargetType.GuestbookEntry;
                exists = await db.GuestbookEntries.AnyAsync(e => e.Id == request.TargetId);
                break;
            default:
                return BadRequest("Unknown report target.");
        }

        if (!exists)
        {
            return NotFound("The reported content no longer exists.");
        }

        db.Reports.Add(new Report
        {
            ReporterId = UserId,
            TargetType = targetType,
            TargetId = request.TargetId,
            Reason = request.Reason.Trim()
        });
        await db.SaveChangesAsync();

        return Ok();
    }

    // GET /api/blocks
    [HttpGet("blocks")]
    public async Task<IActionResult> GetBlocked()
    {
        var rows = await db.UserBlocks
            .Where(b => b.BlockerId == UserId)
            .OrderByDescending(b => b.CreatedAt)
            .Join(db.Users, b => b.BlockedId, u => u.Id,
                (b, u) => new { u.Id, u.FirstName, u.LastName, u.Email, b.CreatedAt })
            .ToListAsync();

        return Ok(rows.Select(r => new SafetyListEntryResponse(r.Id, UserNames.Display(r.FirstName, r.LastName, r.Email), r.CreatedAt)));
    }

    // POST /api/blocks { userId }
    [HttpPost("blocks")]
    public async Task<IActionResult> BlockUser(BlockUserRequest request)
    {
        if (request.UserId == UserId)
        {
            return BadRequest("You cannot block yourself.");
        }

        if (!await db.Users.AnyAsync(u => u.Id == request.UserId))
        {
            return NotFound("User not found.");
        }

        // A block is reversible by design - blocking twice just confirms the existing block.
        var already = await db.UserBlocks.AnyAsync(b => b.BlockerId == UserId && b.BlockedId == request.UserId);
        if (!already)
        {
            db.UserBlocks.Add(new UserBlock { BlockerId = UserId, BlockedId = request.UserId });
            await db.SaveChangesAsync();
        }

        return Ok();
    }

    // DELETE /api/blocks/{userId}
    [HttpDelete("blocks/{userId}")]
    public async Task<IActionResult> Unblock(string userId)
    {
        var block = await db.UserBlocks.FirstOrDefaultAsync(b => b.BlockerId == UserId && b.BlockedId == userId);
        if (block is null)
        {
            return NotFound();
        }

        db.UserBlocks.Remove(block);
        await db.SaveChangesAsync();
        return Ok();
    }

    // GET /api/mutes
    [HttpGet("mutes")]
    public async Task<IActionResult> GetMuted()
    {
        var rows = await db.UserMutes
            .Where(m => m.MuterId == UserId)
            .OrderByDescending(m => m.CreatedAt)
            .Join(db.Users, m => m.MutedId, u => u.Id,
                (m, u) => new { u.Id, u.FirstName, u.LastName, u.Email, m.CreatedAt })
            .ToListAsync();

        return Ok(rows.Select(r => new SafetyListEntryResponse(r.Id, UserNames.Display(r.FirstName, r.LastName, r.Email), r.CreatedAt)));
    }

    // POST /api/mutes { userId }
    [HttpPost("mutes")]
    public async Task<IActionResult> MuteUser(MuteUserRequest request)
    {
        if (request.UserId == UserId)
        {
            return BadRequest("You cannot mute yourself.");
        }

        if (!await db.Users.AnyAsync(u => u.Id == request.UserId))
        {
            return NotFound("User not found.");
        }

        var already = await db.UserMutes.AnyAsync(m => m.MuterId == UserId && m.MutedId == request.UserId);
        if (!already)
        {
            db.UserMutes.Add(new UserMute { MuterId = UserId, MutedId = request.UserId });
            await db.SaveChangesAsync();
        }

        return Ok();
    }

    // DELETE /api/mutes/{userId}
    [HttpDelete("mutes/{userId}")]
    public async Task<IActionResult> Unmute(string userId)
    {
        var mute = await db.UserMutes.FirstOrDefaultAsync(m => m.MuterId == UserId && m.MutedId == userId);
        if (mute is null)
        {
            return NotFound();
        }

        db.UserMutes.Remove(mute);
        await db.SaveChangesAsync();
        return Ok();
    }
}
