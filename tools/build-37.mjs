// DEPRECATED — не использовать.
//
// Первая сборка 3.7.0 записывала в Actor Document полные копии item-документов. Это неверно:
// Foundry 12 ждёт в doc.items массив СТРОКОВЫХ ID, по которым EmbeddedCollectionField.expandEmbedded
// находит записи !actors.items!<actorId>.<itemId>. Массив объектов даёт пустую коллекцию.
//
// Правильная сборка: node tools/restore-37-embedded.mjs --apply
// Проверка:        node tools/verify-37-embedded.mjs
console.error('tools/build-37.mjs устарел: используйте tools/restore-37-embedded.mjs --apply');
process.exit(1);
