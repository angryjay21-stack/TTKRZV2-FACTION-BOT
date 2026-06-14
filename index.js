
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config();

const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  Partials,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
  StringSelectMenuBuilder
} = require('discord.js');

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
  partials: [Partials.Channel]
});

const CONFIG = {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.CLIENT_ID,
  guildId: process.env.GUILD_ID,
  panelChannelId: process.env.PANEL_CHANNEL_ID,
  setAvatar: String(process.env.SET_AVATAR_ON_START || 'false').toLowerCase() === 'true',
  ticketTypes: {
    general_support: {
      label: 'General Support',
      emoji: '💬',
      description: 'Get help with general questions or issues',
      categoryId: process.env.GENERAL_SUPPORT_CATEGORY_ID,
      staffRoleId: process.env.GENERAL_SUPPORT_ROLE_ID,
      channelPrefix: 'general-support'
    },
    free_gang: {
      label: 'Free Gang',
      emoji: '🏁',
      description: 'Register a free gang (10 signups required)',
      categoryId: process.env.FREE_GANG_CATEGORY_ID,
      staffRoleId: process.env.FREE_GANG_ROLE_ID,
      channelPrefix: 'free-gang'
    },
    staff_report: {
      label: 'Staff Report',
      emoji: '📋',
      description: 'Report a staff member',
      categoryId: process.env.STAFF_REPORT_CATEGORY_ID,
      staffRoleId: process.env.STAFF_REPORT_ROLE_ID,
      channelPrefix: 'staff-report'
    },
    kos_ticket: {
      label: '⚔️ Kos Ticket',
      emoji: '⚔️',
      description: 'Open a KOS match ticket',
      categoryId: process.env.KOS_TICKET_CATEGORY_ID,
      staffRoleId: process.env.KOS_TICKET_ROLE_ID,
      channelPrefix: 'kos-ticket'
    }
  }
};

function requiredEnv() {
  const missing = [];
  for (const [key, value] of Object.entries({
    DISCORD_TOKEN: CONFIG.token,
    CLIENT_ID: CONFIG.clientId,
    GUILD_ID: CONFIG.guildId,
    PANEL_CHANNEL_ID: CONFIG.panelChannelId
  })) {
    if (!value) missing.push(key);
  }
  for (const [key, t] of Object.entries(CONFIG.ticketTypes)) {
    if (!t.categoryId) missing.push(`${key.toUpperCase()} category id`);
    if (!t.staffRoleId) missing.push(`${key.toUpperCase()} staff role id`);
  }
  if (missing.length) throw new Error(`Missing config: ${missing.join(', ')}`);
}

function safeName(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'ticket';
}

function hasRoleOrHigher(member, roleId) {
  if (!member || !roleId) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const role = member.guild.roles.cache.get(roleId);
  if (!role) return member.roles.cache.has(roleId);
  return member.roles.highest.comparePositionTo(role) >= 0;
}

function panelEmbed() {
  return new EmbedBuilder()
    .setColor(0x00d9ff)
    .setAuthor({ name: 'TTKRZ V2 Tickets', iconURL: 'attachment://TTKRZV2LOGO.png' })
    .setTitle('Tickets')
    .setDescription('Select a ticket type from the dropdown menu below to open a ticket.')
    .setThumbnail('attachment://TTKRZV2LOGO.png')
    .setImage('attachment://bigttklogo.png');
}

function ticketPanelComponents() {
  const menu = new StringSelectMenuBuilder()
    .setCustomId('ticket_select')
    .setPlaceholder('Select a ticket type')
    .addOptions(Object.entries(CONFIG.ticketTypes).map(([value, t]) => ({
      label: t.label,
      value,
      description: t.description,
      emoji: t.emoji
    })));
  return [new ActionRowBuilder().addComponents(menu)];
}

function ticketButtons() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('ticket_accept').setLabel('Accept Ticket').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('ticket_close').setLabel('End Ticket').setStyle(ButtonStyle.Danger)
    )
  ];
}

async function sendPanel(channel) {
  const files = [
    new AttachmentBuilder(path.join(__dirname, 'TTKRZV2LOGO.png'), { name: 'TTKRZV2LOGO.png' }),
    new AttachmentBuilder(path.join(__dirname, 'bigttklogo.png'), { name: 'bigttklogo.png' })
  ];
  await channel.send({ embeds: [panelEmbed()], components: ticketPanelComponents(), files });
}

async function registerCommands() {
  const commands = [
    new SlashCommandBuilder()
      .setName('ticketpanel')
      .setDescription('Send the ticket panel in the configured ticket panel channel.')
      .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
      .toJSON()
  ];
  const rest = new REST({ version: '10' }).setToken(CONFIG.token);
  await rest.put(Routes.applicationGuildCommands(CONFIG.clientId, CONFIG.guildId), { body: commands });
}

client.once(Events.ClientReady, async () => {
  requiredEnv();
  console.log(`Logged in as ${client.user.tag}`);

  if (CONFIG.setAvatar) {
    try {
      await client.user.setAvatar(path.join(__dirname, 'TTKRZV2LOGO.png'));
      console.log('Avatar updated.');
    } catch (err) {
      console.warn('Avatar not updated:', err.message);
    }
  }

  await registerCommands();

  const panelChannel = await client.channels.fetch(CONFIG.panelChannelId).catch(() => null);
  if (panelChannel) {
    const lastMessages = await panelChannel.messages.fetch({ limit: 10 }).catch(() => null);
    const existing = lastMessages?.find(m => m.author.id === client.user.id && m.components?.length);
    if (!existing) await sendPanel(panelChannel);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand() && interaction.commandName === 'ticketpanel') {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({ content: 'Only administrators can use this command.', ephemeral: true });
      }
      const channel = await client.channels.fetch(CONFIG.panelChannelId);
      await sendPanel(channel);
      return interaction.reply({ content: 'Ticket panel sent.', ephemeral: true });
    }

    if (interaction.isStringSelectMenu() && interaction.customId === 'ticket_select') {
      const typeKey = interaction.values[0];
      const type = CONFIG.ticketTypes[typeKey];
      if (!type) return interaction.reply({ content: 'Invalid ticket type.', ephemeral: true });

      const guild = interaction.guild;
      const member = interaction.member;
      const existing = guild.channels.cache.find(c =>
        c.topic?.includes(`ticket-owner:${interaction.user.id}`) &&
        c.topic?.includes(`ticket-type:${typeKey}`)
      );
      if (existing) return interaction.reply({ content: `You already have this ticket open: ${existing}`, ephemeral: true });

      const staffRole = guild.roles.cache.get(type.staffRoleId);
      if (!staffRole) return interaction.reply({ content: 'Staff role is not configured correctly.', ephemeral: true });

      const channelName = `${type.channelPrefix}-${safeName(interaction.user.username)}`;
      const channel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: type.categoryId,
        topic: `ticket-owner:${interaction.user.id} ticket-type:${typeKey} staff-role:${type.staffRoleId}`,
        permissionOverwrites: [
          { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
          { id: type.staffRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] },
          { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory] }
        ]
      });

      const embed = new EmbedBuilder()
        .setColor(0x00d9ff)
        .setTitle(`${type.label} Ticket`)
        .setDescription(`${interaction.user} created a ticket.\n\n${staffRole} can accept or end this ticket.`)
        .setThumbnail('attachment://TTKRZV2LOGO.png')
        .setImage('attachment://bigttklogo.png');

      await channel.send({
        content: `${interaction.user} ${staffRole}`,
        embeds: [embed],
        components: ticketButtons(),
        files: [
          new AttachmentBuilder(path.join(__dirname, 'TTKRZV2LOGO.png'), { name: 'TTKRZV2LOGO.png' }),
          new AttachmentBuilder(path.join(__dirname, 'bigttklogo.png'), { name: 'bigttklogo.png' })
        ]
      });

      return interaction.reply({ content: `Ticket created: ${channel}`, ephemeral: true });
    }

    if (interaction.isButton() && (interaction.customId === 'ticket_accept' || interaction.customId === 'ticket_close')) {
      const topic = interaction.channel?.topic || '';
      const ownerId = topic.match(/ticket-owner:(\d+)/)?.[1];
      const staffRoleId = topic.match(/staff-role:(\d+)/)?.[1];

      if (!ownerId || !staffRoleId) return interaction.reply({ content: 'This is not a valid ticket channel.', ephemeral: true });

      const allowedStaff = hasRoleOrHigher(interaction.member, staffRoleId);
      const isOwnerClosing = interaction.customId === 'ticket_close' && interaction.user.id === ownerId;

      if (interaction.customId === 'ticket_accept' && !allowedStaff) {
        return interaction.reply({ content: 'Only the assigned staff role or higher can accept this ticket.', ephemeral: true });
      }
      if (interaction.customId === 'ticket_close' && !allowedStaff && !isOwnerClosing) {
        return interaction.reply({ content: 'Only the ticket owner or assigned staff role/higher can end this ticket.', ephemeral: true });
      }

      if (interaction.customId === 'ticket_accept') {
        return interaction.reply({ content: `${interaction.user} accepted this ticket.` });
      }

      await interaction.reply({ content: `<@${ownerId}> <@&${staffRoleId}> this ticket will be deleted in 5 seconds.` });
      setTimeout(async () => {
        await interaction.channel.delete(`Ticket closed by ${interaction.user.tag}`).catch(() => {});
      }, 5000);
    }
  } catch (err) {
    console.error(err);
    const msg = 'Something went wrong. Check the Railway logs.';
    if (interaction.deferred || interaction.replied) {
      await interaction.followUp({ content: msg, ephemeral: true }).catch(() => {});
    } else {
      await interaction.reply({ content: msg, ephemeral: true }).catch(() => {});
    }
  }
});

process.on('unhandledRejection', console.error);
client.login(CONFIG.token);
