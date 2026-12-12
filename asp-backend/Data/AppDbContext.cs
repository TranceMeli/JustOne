using JustOne.Entities;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace JustOne.Data
{
    public class AppDbContext(DbContextOptions<AppDbContext> options)
        : IdentityDbContext<ApplicationUser>(options)
    {
        public DbSet<Post> Posts => Set<Post>();

        public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

        public DbSet<GuestbookEntry> GuestbookEntries => Set<GuestbookEntry>();

        public DbSet<Comment> Comments => Set<Comment>();

        public DbSet<Report> Reports => Set<Report>();

        public DbSet<UserBlock> UserBlocks => Set<UserBlock>();

        public DbSet<UserMute> UserMutes => Set<UserMute>();

        protected override void OnModelCreating(ModelBuilder builder)
        {
            base.OnModelCreating(builder);

            // Every lookup filters by these columns - without indexes SQLite scans the whole table.
            builder.Entity<Post>().HasIndex(p => new { p.UserId, p.CreatedAt });
            builder.Entity<Post>().Property(p => p.Text).HasMaxLength(500);
            builder.Entity<RefreshToken>().HasIndex(t => t.Token).IsUnique();
            builder.Entity<RefreshToken>().HasIndex(t => t.UserId);
            builder.Entity<GuestbookEntry>().HasIndex(e => e.UserId);

            builder.Entity<Report>().HasIndex(r => new { r.TargetType, r.TargetId });
            builder.Entity<Report>().Property(r => r.Reason).HasMaxLength(200);

            // One block/mute per pair - the controller upserts instead of erroring on a repeat.
            builder.Entity<UserBlock>().HasIndex(b => new { b.BlockerId, b.BlockedId }).IsUnique();
            builder.Entity<UserMute>().HasIndex(m => new { m.MuterId, m.MutedId }).IsUnique();

            // Default to the pre-existing behaviour for every row, old and new - EF's column
            // default would otherwise be false, silently disabling comments and hiding the
            // guestbook for every account that existed before this feature shipped.
            builder.Entity<ApplicationUser>().Property(u => u.AllowComments).HasDefaultValue(true);
            builder.Entity<ApplicationUser>().Property(u => u.GuestbookVisible).HasDefaultValue(true);
        }

        protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
        {
            // SQLite has no time zone info, so DateTimes come back as Kind=Unspecified and are
            // serialized without "Z" - the browser would then treat UTC times as local time.
            configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        }

        private class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
            v => v.Kind == DateTimeKind.Local ? v.ToUniversalTime() : v,
            v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
    }
}
