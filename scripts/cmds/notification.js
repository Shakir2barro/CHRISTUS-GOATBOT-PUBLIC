const { getStreamsFromAttachment } = global.utils;

let fonts;
try {
  fonts = require("../../func/font.js");
} catch (error) {}

const PREFIX = "╔════════════════════════════╗";
const SEPARATOR = "━━━━━━━━━━━━━━━━━━━━━━━━━━━━";
const SIGNATURE = "ᏝᏬᏨᎥᎰᎬᏒ ᎷᎾᏒᏁᎨᏁᎶᏕᎿᎯᏒ";

module.exports = {
  config: {
    name: "notification",
    aliases: ["notify", "noti"],
    version: "4.0",
    author: "Lucifer Morningstar",
    countDown: 5,
    role: 4,
    description: "Notification royale à tous les groupes",
    category: "owner",
    guide: {
      fr: "{pn} <message> [-a] [-p]\n-a : mentionner tous les membres\n-p : épingler le message"
    },
    envConfig: {
      delayPerGroup: 250,
      maxRetries: 2,
      batchSize: 10
    }
  },

  onStart: async function ({
    message,
    api,
    event,
    args,
    commandName,
    envCommands,
    threadsData
  }) {
    const config = envCommands[commandName] || this.config.envConfig;
    const {
      delayPerGroup,
      maxRetries,
      batchSize
    } = config;

    const startTime = Date.now();
    const { cleanMessage, options } = this.parseArgs(args);

    if (!cleanMessage && (!event.attachments || event.attachments.length === 0)) {
      return message.reply(this.style(`
╔════════════════════════════╗
     𝐋𝐔𝐂𝐈𝐅𝐄𝐑 𝐌𝐎𝐑𝐍𝐈𝐍𝐆𝐒𝐓𝐀𝐑
╚════════════════════════════╝

❌ Aucun message détecté.

Veuillez écrire un message ou joindre
un média avant de lancer la notification.

${SEPARATOR}
${SIGNATURE}
      `));
    }

    let adminName = "Administrateur";

    try {
      const userInfo = await api.getUserInfo(event.senderID);
      adminName = userInfo?.[event.senderID]?.name || adminName;
    } catch {}

    const prepared = await this.prepareMessage({
      event,
      message: cleanMessage,
      options,
      adminName
    });

    const allThreads = await this.getActiveThreads(threadsData, api);

    if (!allThreads.length) {
      return message.reply(this.style(`
╔════════════════════════════╗
      𝐀𝐔𝐂𝐔𝐍 𝐃𝐄𝐒𝐓𝐈𝐍𝐀𝐓𝐀𝐈𝐑𝐄
╚════════════════════════════╝

❌ Aucun groupe actif disponible.

${SIGNATURE}
      `));
    }

    const confirmMsg = `
╔════════════════════════════╗
     𝐋𝐔𝐂𝐈𝐅𝐄𝐑 𝐌𝐎𝐑𝐍𝐈𝐍𝐆𝐒𝐓𝐀𝐑
       𝐍𝐎𝐓𝐈𝐅𝐈𝐂𝐀𝐓𝐈𝐎𝐍
╚════════════════════════════╝

⚜️ 𝐑𝐄́𝐒𝐔𝐌𝐄́ 𝐃𝐄 𝐋'𝐎𝐏𝐄́𝐑𝐀𝐓𝐈𝐎𝐍

➤ Destinataires : ${allThreads.length} groupes
➤ Délai : ${delayPerGroup} ms
➤ Mention générale : ${options.tagAll ? "Activée" : "Désactivée"}
➤ Épinglage : ${options.pin ? "Activé" : "Désactivé"}
➤ Administrateur : ${adminName}
➤ Média : ${prepared.rawAttachments.length ? "Oui" : "Non"}

${SEPARATOR}

⚠️ 𝐂𝐎𝐍𝐅𝐈𝐑𝐌𝐀𝐓𝐈𝐎𝐍 𝐑𝐄𝐐𝐔𝐈𝐒𝐄

Répondez « oui » pour autoriser l'envoi.
Répondez « non » pour annuler.

⏳ Vous disposez de 30 secondes.

${SEPARATOR}
${SIGNATURE}
`;

    const replyMsg = await message.reply(this.style(confirmMsg));

    global.GoatBot.onReply.set(replyMsg.messageID, {
      commandName: this.config.name,
      author: event.senderID,
      type: "confirm_notification",
      prepared,
      allThreads,
      delayPerGroup,
      maxRetries,
      batchSize,
      startTime,
      adminId: event.senderID,
      adminName,
      messageID: replyMsg.messageID
    });

    setTimeout(() => {
      const data = global.GoatBot.onReply.get(replyMsg.messageID);

      if (data && data.author === event.senderID) {
        global.GoatBot.onReply.delete(replyMsg.messageID);

        message.reply(this.style(`
╔════════════════════════════╗
       𝐎𝐏𝐄́𝐑𝐀𝐓𝐈𝐎𝐍 𝐄𝐗𝐏𝐈𝐑𝐄́𝐄
╚════════════════════════════╝

⏳ Le délai de confirmation est terminé.
L'envoi a été annulé.

${SIGNATURE}
        `));

        message.unsend(replyMsg.messageID).catch(() => {});
      }
    }, 30000);
  },

  onReply: async function ({
    message,
    event,
    Reply,
    api
  }) {
    if (Reply.author !== event.senderID) return;

    const answer = (event.body || "").trim().toLowerCase();

    if (answer !== "oui") {
      global.GoatBot.onReply.delete(Reply.messageID);

      message.unsend(Reply.messageID).catch(() => {});

      return message.reply(this.style(`
╔════════════════════════════╗
       𝐎𝐏𝐄́𝐑𝐀𝐓𝐈𝐎𝐍 𝐀𝐍𝐍𝐔𝐋𝐄́𝐄
╚════════════════════════════╝

❌ La notification a été annulée.

Aucun groupe n'a été contacté.

${SIGNATURE}
      `));
    }

    const {
      prepared,
      allThreads,
      delayPerGroup,
      maxRetries,
      batchSize,
      startTime,
      adminId,
      adminName,
      messageID
    } = Reply;

    global.GoatBot.onReply.delete(messageID);
    message.unsend(messageID).catch(() => {});

    await message.reply(this.style(`
╔════════════════════════════╗
       𝐓𝐑𝐀𝐍𝐒𝐌𝐈𝐒𝐒𝐈𝐎𝐍 𝐄𝐍 𝐂𝐎𝐔𝐑𝐒
╚════════════════════════════╝

⚜️ L'ordre a été confirmé.

➤ Groupes ciblés : ${allThreads.length}
➤ Statut : Envoi en cours
➤ Initiateur : ${adminName}

Veuillez patienter pendant la transmission.

${SEPARATOR}
${SIGNATURE}
    `));

    const results = await this.sendBulkNotifications({
      api,
      threads: allThreads,
      baseMessage: prepared,
      options: prepared.options,
      adminId,
      adminName,
      delayPerGroup,
      maxRetries,
      batchSize
    });

    const totalTime = ((Date.now() - startTime) / 1000).toFixed(2);
    const total = results.success.length + results.failed.length;
    const successRate = total
      ? ((results.success.length / total) * 100).toFixed(1)
      : "0";

    const report = `
╔════════════════════════════╗
       𝐑𝐀𝐏𝐏𝐎𝐑𝐓 𝐃𝐄 𝐓𝐑𝐀𝐍𝐒𝐌𝐈𝐒𝐒𝐈𝐎𝐍
╚════════════════════════════╝

⚜️ 𝐑𝐄́𝐒𝐔𝐋𝐓𝐀𝐓 𝐅𝐈𝐍𝐀𝐋

✦ Total : ${total}
✦ Réussis : ${results.success.length}
✦ Échecs : ${results.failed.length}
✦ Taux de réussite : ${successRate}%
✦ Durée : ${totalTime} secondes

${results.failed.length
  ? `⚠️ ${results.failed.length} groupe(s) n'ont pas reçu la notification.`
  : "👑 Toutes les notifications ont été transmises avec succès."}

${SEPARATOR}
𝐋𝐚 𝐭𝐫𝐚𝐧𝐬𝐦𝐢𝐬𝐬𝐢𝐨𝐧 𝐞𝐬𝐭 𝐭𝐞𝐫𝐦𝐢𝐧𝐞́𝐞.

${SIGNATURE}
`;

    return message.reply(this.style(report));
  },

  style(text) {
    try {
      return fonts?.bold ? fonts.bold(text) : text;
    } catch {
      return text;
    }
  },

  parseArgs(args) {
    const options = {
      tagAll: false,
      pin: false
    };

    const messageParts = [];

    for (const arg of args) {
      if (arg === "-a" || arg === "--all") {
        options.tagAll = true;
      } else if (arg === "-p" || arg === "--pin") {
        options.pin = true;
      } else {
        messageParts.push(arg);
      }
    }

    return {
      cleanMessage: messageParts.join(" "),
      options
    };
  },

  async prepareMessage({
    event,
    message,
    options,
    adminName
  }) {
    const title = "𝐍𝐎𝐓𝐈𝐅𝐈𝐂𝐀𝐓𝐈𝐎𝐍 𝐎𝐅𝐅𝐈𝐂𝐈𝐄𝐋𝐋𝐄";

    const body = `
╔════════════════════════════╗
     ${title}
╚════════════════════════════╝

⚜️ 𝐌𝐄𝐒𝐒𝐀𝐆𝐄 𝐃𝐄 𝐋'𝐀𝐃𝐌𝐈𝐍𝐈𝐒𝐓𝐑𝐀𝐓𝐈𝐎𝐍

👤 Émetteur : ${adminName}

${SEPARATOR}

💬 𝐌𝐄𝐒𝐒𝐀𝐆𝐄 :

${message || "📎 Message accompagné d'un média."}

${SEPARATOR}

⚜️ 𝐓𝐑𝐀𝐍𝐒𝐌𝐈𝐒𝐒𝐈𝐎𝐍 𝐎𝐅𝐅𝐈𝐂𝐈𝐄𝐋𝐋𝐄
${SIGNATURE}
`;

    const attachments = [
      ...(event.attachments || []),
      ...(event.messageReply?.attachments || [])
    ].filter(item =>
      ["photo", "png", "animated_image", "video", "audio"].includes(item.type)
    );

    return {
      bodyTemplate: body,
      rawAttachments: attachments,
      options
    };
  },

  async getActiveThreads(threadsData, api) {
    const allThreads = await threadsData.getAll();
    const botID = api.getCurrentUserID();

    return allThreads.filter(thread =>
      thread.isGroup &&
      thread.members?.some(member =>
        member.userID === botID && member.inGroup
      )
    );
  },

  async sendBulkNotifications({
    api,
    threads,
    baseMessage,
    options,
    adminId,
    adminName,
    delayPerGroup,
    maxRetries,
    batchSize
  }) {
    const results = {
      success: [],
      failed: []
    };

    for (let i = 0; i < threads.length; i += batchSize) {
      const batch = threads.slice(i, i + batchSize);

      for (const thread of batch) {
        try {
          let groupName = thread.threadName || "Groupe inconnu";
          let membersData = thread.members;

          if (!thread.threadName || !membersData) {
            const info = await api.getThreadInfo(thread.threadID);

            groupName = info.threadName || groupName;
            membersData = membersData || info.userInfo || [];
          }

          const personalizedBody = `
${baseMessage.bodyTemplate}

🏷️ 𝐃𝐄𝐒𝐓𝐈𝐍𝐀𝐓𝐈𝐎𝐍 : ${groupName}
${SEPARATOR}
`;

          const res = await this.sendWithRetry({
            api,
            threadID: thread.threadID,
            body: personalizedBody,
            rawAttachments: baseMessage.rawAttachments,
            options,
            membersData,
            adminId,
            adminName,
            maxRetries
          });

          if (res.success) {
            results.success.push(thread.threadID);
          } else {
            results.failed.push(thread.threadID);
          }
        } catch (error) {
          results.failed.push(thread.threadID);
        }

        await this.delay(delayPerGroup);
      }

      if (i + batchSize < threads.length) {
        await this.delay(1000);
      }
    }

    return results;
  },

  async sendWithRetry({
    api,
    threadID,
    body,
    rawAttachments,
    options,
    membersData,
    adminId,
    adminName,
    maxRetries
  }) {
    let lastError;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        let finalBody = body;
        const mentions = [];

        // Mention de l'administrateur
        if (adminName && finalBody.includes(adminName)) {
          const index = finalBody.indexOf(adminName);

          mentions.push({
            id: adminId,
            tag: adminName,
            fromIndex: index
          });
        }

        // Préparation du message
        const formSend = {
          body: finalBody,
          mentions
        };

        // Pièces jointes
        if (rawAttachments?.length) {
          formSend.attachment =
            await getStreamsFromAttachment(rawAttachments);
        }

        // Mention de tous les membres
        if (options.tagAll && membersData?.length) {
          const botID = api.getCurrentUserID();

          const members = membersData.filter(member =>
            member.userID &&
            member.userID !== botID &&
            member.userID !== adminId &&
            member.inGroup !== false
          );

          if (members.length) {
            formSend.body += "\n\n⚜️ 𝐌𝐄𝐌𝐁𝐑𝐄𝐒 :\n";

            let offset = formSend.body.length;

            for (const member of members) {
              const tagText = member.name || member.userID;

              formSend.body += tagText + " ";

              mentions.push({
                id: member.userID,
                tag: tagText,
                fromIndex: offset
              });

              offset += tagText.length + 1;
            }
          }
        }

        const info = await api.sendMessage(formSend, threadID);

        // Épinglage
        if (options.pin && info?.messageID) {
          try {
            await api.pinMessage(info.messageID, threadID);
          } catch (pinError) {
            // Le message est envoyé même si l'épinglage échoue.
          }
        }

        return {
          success: true
        };
      } catch (error) {
        lastError = error;

        if (attempt < maxRetries) {
          await this.delay(1000 * (attempt + 1));
        }
      }
    }

    return {
      success: false,
      error: lastError?.message
    };
  },

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
};
